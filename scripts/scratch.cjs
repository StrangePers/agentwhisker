"use strict";

const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");

async function withScratch(prefix, run) {
  const parent = await fs.realpath(os.tmpdir());
  const directory = await fs.mkdtemp(path.join(parent, prefix));
  let runError;
  try {
    return await run(directory);
  } catch (error) {
    runError = { error };
    throw error;
  } finally {
    try {
      const resolved = await fs.realpath(directory).catch(error => {
        if (error.code !== "ENOENT") throw error;
      });
      if (resolved) {
        if (resolved !== directory || path.dirname(resolved) !== parent) {
          throw new Error("Scratch directory was redirected");
        }
        await fs.rm(directory, { recursive: true, force: true, maxRetries: 8, retryDelay: 150 });
      }
    } catch (error) {
      const cleanupError = new Error(`Could not remove scratch directory ${directory}`, { cause: error });
      if (runError) {
        throw new AggregateError([runError.error, cleanupError], "Run and scratch cleanup failed");
      }
      throw cleanupError;
    }
  }
}

module.exports = { withScratch };
