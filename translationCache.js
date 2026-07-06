import fs from "fs";
import crypto from "crypto";

/**
 * 生成稳定 hash
 * 用于把一段文本和翻译配置转换成缓存 key。
 */
function createHash(input) {
  return crypto
    .createHash("sha256")
    .update(input, "utf-8")
    .digest("hex");
}

/**
 * 创建缓存管理器
 */
export function createTranslationCache(options = {}) {
  const cacheFile = options.cacheFile || "./cache.json";
  const enabled = options.enabled ?? true;

  function loadCache() {
    if (!enabled) {
      return {};
    }

    try {
      if (!fs.existsSync(cacheFile)) {
        return {};
      }

      const content = fs.readFileSync(cacheFile, "utf-8");

      if (!content.trim()) {
        return {};
      }

      return JSON.parse(content);
    } catch (error) {
      console.warn("读取缓存失败，将使用空缓存：", error.message);
      return {};
    }
  }

  function saveCache(cacheData) {
    if (!enabled) {
      return;
    }

    try {
      fs.writeFileSync(
        cacheFile,
        JSON.stringify(cacheData, null, 2),
        "utf-8"
      );
    } catch (error) {
      console.warn("写入缓存失败：", error.message);
    }
  }

  /**
   * 根据原文、模型、语言、术语表等信息生成缓存 key。
   *
   * 注意：
   * output_mode 不放进 key。
   * 因为缓存的是纯译文，不是最终输出格式。
   */
  function buildCacheKey({
    text,
    sourceLanguage,
    targetLanguage,
    model,
    terminologyPrompt,
    preserveMarkdown
  }) {
    const rawKey = JSON.stringify({
      text,
      sourceLanguage,
      targetLanguage,
      model,
      terminologyPrompt,
      preserveMarkdown
    });

    return createHash(rawKey);
  }

  function get(cacheKey) {
    if (!enabled) {
      return null;
    }

    const cacheData = loadCache();
    return cacheData[cacheKey] || null;
  }

  function set(cacheKey, value) {
    if (!enabled) {
      return;
    }

    const cacheData = loadCache();

    cacheData[cacheKey] = {
      value,
      createdAt: new Date().toISOString()
    };

    saveCache(cacheData);
  }

  function clear() {
    saveCache({});
  }

  return {
    enabled,
    buildCacheKey,
    get,
    set,
    clear
  };
}