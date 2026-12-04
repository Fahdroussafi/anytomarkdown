import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { normalizeExt } from "../shared/formats.js";
import { getEffectivePass, resolveQuotaKey } from "../device.js";
import { runConversion } from "../workers/dispatch.js";

export function registerConvertRoutes(app, { store, jobs, config }) {
  async function handleConvert(req, reply, { isApiV1 = false } = {}) {
    let apiAuth = null;
    let quotaKey = "";
    let activePass = null;
    let maxFileMb = config.maxFileMbPro;
    if (isApiV1) {
      const authHeader = String(req.headers.authorization || "");
      const token = authHeader.startsWith("Bearer ")
        ? authHeader.slice(7).trim()
        : "";
      apiAuth = store.consumeApiKey(token);
      if (!apiAuth.ok) {
        return reply
          .code(apiAuth.reason === "quota_exceeded" ? 429 : 401)
          .send({
            error:
              apiAuth.reason === "quota_exceeded"
                ? "Monthly API quota reached"
                : "Invalid or missing API key",
          });
      }
    } else {
      const effective = await getEffectivePass(req, reply, { store, config });
      activePass = effective.pass;
      quotaKey = resolveQuotaKey(req, reply, { store, config });
      if (activePass) {
        maxFileMb = activePass.maxFileMb || config.maxFileMbPro;
      } else {
        maxFileMb = config.maxFileMbFree;
        const used = store.getDailyCount(quotaKey);
        if (used >= config.freeDailyLimit) {
          return reply.code(429).send({
            error: `Daily free cloud limit (${config.freeDailyLimit}) reached on this device. Browser-local conversions remain unlimited.`,
            code: "QUOTA_EXCEEDED",
            limit: config.freeDailyLimit,
            used,
          });
        }
      }
    }

    const { id, dir } = await jobs.createWorkDir();
    let inputPath = "";
    let origName = "";
    let sourceExt = "";
    let targetExt = "";
    const fields = {};

    try {
      for await (const part of req.parts()) {
        if (part.type === "file") {
          origName = path.basename(part.filename || "upload");
          sourceExt = normalizeExt(origName);
          if (!sourceExt) {
            part.file.resume();
            await jobs.cleanupDir(dir);
            return reply
              .code(400)
              .send({ error: "Uploaded file is missing an extension" });
          }
          inputPath = path.join(dir, `in-${id}.${sourceExt}`);
          await pipeline(part.file, fs.createWriteStream(inputPath));
          if (part.file.truncated) {
            await jobs.cleanupDir(dir);
            return reply
              .code(413)
              .send({ error: `File exceeds ${maxFileMb} MB limit` });
          }
        } else {
          fields[part.fieldname] = String(part.value ?? "");
        }
      }

      targetExt = normalizeExt(fields.target || req.query?.target);
      const quality = Number(fields.quality || req.query?.quality || 88);
      const options = {
        dpi: Number(fields.dpi || req.query?.dpi || 150),
        level: fields.level || req.query?.level || "recommended",
        lang: fields.lang || req.query?.lang || "eng+fra",
        password: fields.password ?? req.query?.password ?? "",
        pageSize: fields.pageSize || req.query?.pageSize || "fit",
        margin: Number(fields.margin || req.query?.margin || 0),
      };

      if (!inputPath || !sourceExt || !targetExt) {
        await jobs.cleanupDir(dir);
        return reply.code(400).send({
          error: "Provide both a valid file upload and target format",
        });
      }

      const inStat = await fsp.stat(inputPath);
      if (inStat.size > maxFileMb * 1024 * 1024) {
        await jobs.cleanupDir(dir);
        return reply
          .code(413)
          .send({ error: `File exceeds ${maxFileMb} MB limit for your ${activePass ? activePass.plan : "Free"} plan` });
      }
      const started = Date.now();
      const result = await runConversion({
        jobs,
        inputPath,
        originalName: origName,
        fromExt: sourceExt,
        toExt: targetExt,
        outDir: dir,
        quality,
        options,
      });
      const outStat = await fsp.stat(result.outputPath);
      const elapsedMs = Date.now() - started;

      // Remove original input immediately; keep only converted output
      await fsp.rm(inputPath, { force: true }).catch(() => {});

      if (!isApiV1 && !activePass) {
        store.incrementDailyCount(quotaKey, 1);
      }
      store.recordConversionStats({
        count: 1,
        bytesIn: inStat.size,
        bytesOut: outStat.size,
      });

      if (isApiV1) {
        reply.header("Content-Type", result.mime);
        reply.header(
          "Content-Disposition",
          `attachment; filename="${result.downloadName}"`,
        );
        reply.header("Content-Security-Policy", "default-src 'none'; sandbox");
        reply.header("X-FlipKit-Elapsed-Ms", String(elapsedMs));
        reply.header("X-FlipKit-Remaining", String(apiAuth.remaining));
        const stream = fs.createReadStream(result.outputPath);
        stream.on("close", () => jobs.cleanupDir(dir).catch(() => {}));
        return reply.send(stream);
      }

      const token = jobs.registerResult({
        dir,
        outputPath: result.outputPath,
        downloadName: result.downloadName,
        mime: result.mime,
      });

      return reply.send({
        ok: true,
        token,
        downloadUrl: `/api/download/${token}`,
        deleteUrl: `/api/jobs/${token}`,
        filename: result.downloadName,
        bytesIn: inStat.size,
        bytesOut: outStat.size,
        elapsedMs,
        expiresInSec: Math.round(config.jobTtlMs / 1000),
      });
    } catch (err) {
      await jobs.cleanupDir(dir);
      const code = err.statusCode || 500;
      req.log.error({ err, sourceExt, targetExt }, "Conversion failed");
      return reply
        .code(code)
        .send({ error: err.message || "Conversion failed" });
    }
  }

  app.post(
    "/api/convert",
    { config: { rateLimit: { max: 20, timeWindow: "1 minute" } } },
    (req, reply) => handleConvert(req, reply, { isApiV1: false }),
  );
  app.post("/api/v1/convert", (req, reply) =>
    handleConvert(req, reply, { isApiV1: true }),
  );

  app.get("/api/download/:token", async (req, reply) => {
    const item = jobs.getResult(req.params.token);
    if (!item)
      return reply.code(404).send({ error: "File expired or deleted" });

    reply.header("Content-Type", item.mime);
    reply.header(
      "Content-Disposition",
      `attachment; filename="${item.downloadName}"`,
    );
    reply.header("Content-Security-Policy", "default-src 'none'; sandbox");
    reply.header("Cache-Control", "no-store");
    return reply.send(fs.createReadStream(item.outputPath));
  });

  app.delete("/api/jobs/:token", async (req, reply) => {
    const deleted = await jobs.deleteResult(req.params.token);
    return reply.send({ ok: true, deleted });
  });
}
