// outputFormatter.js

/**
 * 根据输出模式生成最终写入剪贴板的内容
 *
 * 支持模式：
 * 1. replace：只输出译文，用于替换原文
 * 2. append_below：保留原文，并在下方追加译文
 */
export function buildOutputText(sourceText, translatedText, outputMode = "replace") {
  const cleanSourceText = sourceText.trim();
  const cleanTranslatedText = translatedText.trim();

  if (outputMode === "replace") {
    return cleanTranslatedText;
  }

  if (outputMode === "append_below") {
    return `${cleanSourceText}\n\n---\n\n${cleanTranslatedText}`;
  }

  console.log(`未知 output_mode：${outputMode}，默认使用 replace 模式。`);
  return cleanTranslatedText;
}