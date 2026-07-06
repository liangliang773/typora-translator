import fs from "fs";
import express from "express";
import cors from "cors";
import axios from "axios";

import {
  protectMarkdown,
  restoreMarkdown,
  validateRestore
} from "./markdownProtector.js";

import { buildOutputText } from "./outputFormatter.js";

import {
  loadTerminology,
  buildTerminologyPrompt
} from "./terminologyManager.js";

import { createTranslationCache } from "./translationCache.js";

/**
 * ==============================
 * 1. 读取配置
 * ==============================
 */

const config = JSON.parse(fs.readFileSync("./config.json", "utf-8"));

const terminology = loadTerminology();
const terminologyPrompt = buildTerminologyPrompt(terminology);

const cache = createTranslationCache({
  enabled: config.cache_enabled ?? true,
  cacheFile: config.cache_file || "./cache.json"
});

const app = express();

/**
 * ==============================
 * 2. Express 基础配置
 * ==============================
 */

app.use(cors());

app.use(express.json({
  limit: "10mb"
}));

/**
 * ==============================
 * 3. 自动识别翻译方向
 * ==============================
 */

/**
 * 清理不适合参与语言判断的 Markdown 内容
 */
function cleanTextForLanguageDetection(text) {
  return text
    // 去掉代码块
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/~~~[\s\S]*?~~~/g, " ")

    // 去掉行内代码
    .replace(/`[^`\n]+`/g, " ")

    // 去掉 URL
    .replace(/https?:\/\/[^\s)]+/g, " ")

    // 去掉 Markdown 图片
    .replace(/!\[[^\]]*\]\([^)]+\)/g, " ")

    // 保留链接文字，去掉链接 URL
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")

    // 去掉 Markdown 标记符号
    .replace(/[#>*_\-\[\]()`|]/g, " ")

    // 去掉数字和常见符号
    .replace(/[0-9.,:;!?'"“”‘’/\\+=~@#$%^&{}<>]/g, " ");
}

/**
 * 判断文本主要是中文还是英文
 */
function detectTextLanguage(text) {
  const cleanText = cleanTextForLanguageDetection(text);

  const chineseMatches = cleanText.match(/[\u4e00-\u9fff]/g) || [];
  const englishMatches = cleanText.match(/[A-Za-z]/g) || [];

  const chineseCount = chineseMatches.length;
  const englishCount = englishMatches.length;

  const total = chineseCount + englishCount;

  if (total === 0) {
    return {
      language: "unknown",
      chineseCount,
      englishCount,
      chineseRatio: 0,
      englishRatio: 0
    };
  }

  return {
    language: chineseCount >= englishCount ? "Chinese" : "English",
    chineseCount,
    englishCount,
    chineseRatio: chineseCount / total,
    englishRatio: englishCount / total
  };
}

/**
 * 根据文本自动判断翻译方向
 */
function detectTranslationDirection(text) {
  const detection = detectTextLanguage(text);

  console.log("\n语言检测结果：");
  console.log(detection);

  if (detection.language === "Chinese") {
    return {
      direction: "zh_to_en",
      source_language: "Chinese",
      target_language: "English",
      detection
    };
  }

  if (detection.language === "English") {
    return {
      direction: "en_to_zh",
      source_language: "English",
      target_language: "Chinese",
      detection
    };
  }

  const defaultDirection = config.auto_detect_default_direction || "zh_to_en";
  const directions = config.translation_directions || {};

  if (directions[defaultDirection]) {
    return {
      direction: defaultDirection,
      source_language: directions[defaultDirection].source_language,
      target_language: directions[defaultDirection].target_language,
      detection
    };
  }

  return {
    direction: "zh_to_en",
    source_language: "Chinese",
    target_language: "English",
    detection
  };
}

/**
 * 解析最终翻译方向
 *
 * 支持：
 * - direction: "auto"      自动识别
 * - direction: "zh_to_en"  强制中译英
 * - direction: "en_to_zh"  强制英译中
 * - 不传 direction 且 config.auto_detect_direction=true，则自动识别
 * - 否则使用 config 默认 source_language / target_language
 */
function resolveTranslationDirection(direction, text) {
  const directions = config.translation_directions || {};

  if (
    direction === "auto" ||
    (!direction && config.auto_detect_direction === true)
  ) {
    return detectTranslationDirection(text);
  }

  if (direction && directions[direction]) {
    return {
      direction,
      source_language: directions[direction].source_language,
      target_language: directions[direction].target_language,
      detection: null
    };
  }

  return {
    direction: "default",
    source_language: config.source_language || "Chinese",
    target_language: config.target_language || "English",
    detection: null
  };
}

/**
 * ==============================
 * 4. 健康检查接口
 * ==============================
 */

app.get("/health", (req, res) => {
  res.json({
    success: true,
    message: "Hunyuan Typora Translate Server is running."
  });
});

/**
 * ==============================
 * 5. 清空缓存接口
 * ==============================
 */

app.post("/cache/clear", (req, res) => {
  cache.clear();

  res.json({
    success: true,
    message: "缓存已清空。"
  });
});

/**
 * ==============================
 * 6. 翻译接口
 * ==============================
 */

app.post("/translate", async (req, res) => {
  try {
    const {
      text,
      output_mode,
      direction
    } = req.body;

    if (!text || text.trim() === "") {
      return res.status(400).json({
        success: false,
        message: "待翻译文本不能为空。"
      });
    }

    /**
     * 1. 自动识别或解析翻译方向
     */
    const translationDirection = resolveTranslationDirection(direction, text);

    const resolvedDirection = translationDirection.direction;
    const sourceLanguage = translationDirection.source_language;
    const targetLanguage = translationDirection.target_language;

    console.log("\n收到翻译请求：");
    console.log("请求方向：", direction || "auto/default");
    console.log("实际方向：", `${sourceLanguage} -> ${targetLanguage}`);
    console.log(text);

    /**
     * 2. 生成缓存 key
     *
     * 注意：
     * 缓存 key 必须包含 sourceLanguage 和 targetLanguage。
     * 这样同一段文本在中译英、英译中时不会缓存混乱。
     */
    const cacheKey = cache.buildCacheKey({
      text,
      sourceLanguage,
      targetLanguage,
      model: config.model,
      terminologyPrompt,
      preserveMarkdown: config.preserveMarkdown
    });

    console.log("缓存 key：", cacheKey);

    /**
     * 3. 查询缓存
     */
    const cachedItem = cache.get(cacheKey);

    if (cachedItem) {
      console.log("\n命中翻译缓存，跳过模型请求。");

      const finalText = buildOutputText(
        text,
        cachedItem.value,
        output_mode || config.output_mode || "replace"
      );

      return res.json({
        success: true,
        cached: true,
        direction: resolvedDirection,
        sourceLanguage,
        targetLanguage,
        detection: translationDirection.detection,
        translatedText: finalText
      });
    }

    /**
     * 4. Markdown 结构保护
     */
    const { protectedText, placeholders } = protectMarkdown(text);

    /**
     * 5. 构造 Prompt
     */
    const prompt = `
    请将下面的 Markdown 内容从 ${sourceLanguage} 翻译成 ${targetLanguage}。

    要求：
    1. 只输出翻译结果；
    2. 保留 Markdown 格式；
    3. 保留标题、列表、表格、链接、图片、引用格式；
    4. 不要翻译代码块、行内代码、数学公式、HTML 标签和 YAML 元信息；
    5. 不要修改任何形如 §§MD0§§、§§MD1§§ 的占位符；
    6. 占位符必须原样保留，不能添加空格、翻译、删除或改写；
    7. 不要添加解释。
    8. 如果文本中出现术语表中的词，请严格按照术语表翻译。

    ${terminologyPrompt}

    待翻译内容：
    ${protectedText}
    `;

    console.log("\n正在请求模型接口：");
    console.log(config.api_url);

    /**
     * 6. 请求远程 Hunyuan-MT / vLLM 接口
     */
    const response = await axios.post(
      config.api_url,
      {
        model: config.model,
        messages: [
          {
            role: "user",
            content: prompt
          }
        ],
        temperature: config.temperature ?? 0.2,
        max_tokens: config.max_tokens || 2048
      },
      {
        timeout: config.timeout || 60000,
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${config.api_key}`
        }
      }
    );

    const translatedText = response.data?.choices?.[0]?.message?.content;

    if (!translatedText) {
      return res.status(500).json({
        success: false,
        message: "翻译接口返回了结果，但没有找到译文字段。",
        raw: response.data
      });
    }

    /**
     * 7. 恢复 Markdown 占位符
     */
    const restoredTranslatedText = restoreMarkdown(
      translatedText.trim(),
      placeholders
    );

    /**
     * 8. 检查是否存在未恢复的占位符
     */
    const validateResult = validateRestore(restoredTranslatedText);

    if (!validateResult.success) {
      console.warn("存在未恢复的占位符：", validateResult.unrecoveredTokens);
    }

    /**
     * 9. 写入缓存
     *
     * 这里只缓存纯译文，不缓存 replace / append_below 后的最终格式。
     */
    cache.set(cacheKey, restoredTranslatedText);

    /**
     * 10. 根据输出模式生成最终内容
     */
    const finalText = buildOutputText(
      text,
      restoredTranslatedText,
      output_mode || config.output_mode || "replace"
    );

    console.log("\n翻译完成：");
    console.log(finalText);

    /**
     * 11. 返回给 Typora 插件
     */
    return res.json({
      success: true,
      cached: false,
      direction: resolvedDirection,
      sourceLanguage,
      targetLanguage,
      detection: translationDirection.detection,
      translatedText: finalText
    });
  } catch (error) {
    console.error("\n翻译失败：", error.message);

    if (error.response) {
      return res.status(error.response.status || 500).json({
        success: false,
        message: "模型接口返回错误。",
        detail: error.response.data
      });
    }

    if (error.code === "ECONNREFUSED") {
      return res.status(500).json({
        success: false,
        message: "连接模型服务失败，请确认 Hunyuan-MT / vLLM 服务已经启动。"
      });
    }

    if (error.code === "ECONNABORTED") {
      return res.status(500).json({
        success: false,
        message: "请求超时，请适当调大 config.json 中的 timeout。"
      });
    }

    return res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

/**
 * ==============================
 * 7. 启动本地服务
 * ==============================
 */

const PORT = config.server_port || 3000;

app.listen(PORT, () => {
  console.log(`Hunyuan Typora Translate Server started: http://localhost:${PORT}`);
});