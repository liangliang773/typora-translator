/**
 * Markdown 保护模块
 *
 * 作用：
 * 在翻译前保护 Markdown 中不应该被模型修改的内容；
 * 翻译后再恢复这些内容，防止代码、公式、链接、HTML 等结构被破坏。
 */

export function protectMarkdown(text) {
  const placeholders = [];
  let protectedText = text;

  function savePlaceholder(content, type) {
    const token = `§§MD${placeholders.length}§§`;

    placeholders.push({
      token,
      content,
      type
    });

    return token;
  }

  /**
   * 1. 保护 YAML Front Matter
   * 只匹配文档开头的 --- ... ---
   */
  protectedText = protectedText.replace(/^---\s*\n[\s\S]*?\n---\s*(?=\n|$)/, match => {
    return savePlaceholder(match, "yaml_front_matter");
  });

  /**
   * 2. 保护代码块
   * 支持 ``` 和 ~~~
   */
  protectedText = protectedText.replace(/(```[\s\S]*?```|~~~[\s\S]*?~~~)/g, match => {
    return savePlaceholder(match, "code_block");
  });

  /**
   * 3. 保护块级数学公式
   * $$ ... $$
   */
  protectedText = protectedText.replace(/\$\$[\s\S]*?\$\$/g, match => {
    return savePlaceholder(match, "math_block");
  });

  /**
   * 4. 保护行内代码
   * `...`
   */
  protectedText = protectedText.replace(/`[^`\n]+`/g, match => {
    return savePlaceholder(match, "inline_code");
  });

  /**
   * 5. 保护行内数学公式
   * $...$
   *
   * 注意：
   * 这里尽量避免匹配到普通货币符号。
   */
  protectedText = protectedText.replace(/(?<!\$)\$[^$\n]+\$(?!\$)/g, match => {
    return savePlaceholder(match, "math_inline");
  });

  /**
   * 6. 保护 HTML 块
   * 简单保护常见块级 HTML 标签
   */
  protectedText = protectedText.replace(
    /<(div|table|thead|tbody|tr|td|th|section|article|figure|figcaption|details|summary|pre|script|style)(\s[^>]*)?>[\s\S]*?<\/\1>/gi,
    match => {
      return savePlaceholder(match, "html_block");
    }
  );

  /**
   * 7. 保护图片
   * ![alt](url)
   *
   * 这里整体保护，避免 alt 和 url 被破坏。
   */
  protectedText = protectedText.replace(/!\[[^\]]*\]\([^)]+\)/g, match => {
    return savePlaceholder(match, "image");
  });

  /**
   * 8. 保护 Markdown 链接中的 URL
   * [text](url)
   *
   * 链接文字保留给模型翻译，URL 单独保护。
   */
  protectedText = protectedText.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (match, linkText, url) => {
    const urlToken = savePlaceholder(url, "link_url");
    return `[${linkText}](${urlToken})`;
  });

  /**
   * 9. 保护裸 URL
   */
  protectedText = protectedText.replace(/https?:\/\/[^\s)]+/g, match => {
    return savePlaceholder(match, "raw_url");
  });

  /**
   * 10. 保护 HTML 标签
   * 例如 <br>, <span>, </span>
   */
  protectedText = protectedText.replace(/<\/?[^>\s]+[^>]*>/g, match => {
    return savePlaceholder(match, "html_tag");
  });

  /**
   * 11. 保护 Markdown 表格分隔行
   * 例如：
   * |---|---|
   * |:---|---:|
   */
  protectedText = protectedText.replace(
    /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/gm,
    match => {
      return savePlaceholder(match, "table_separator");
    }
  );

  return {
    protectedText,
    placeholders
  };
}

/**
 * 将翻译结果中的占位符恢复成原始 Markdown 内容
 */
export function restoreMarkdown(text, placeholders) {
  let restoredText = text;

  for (const item of placeholders) {
    restoredText = restoredText.replaceAll(item.token, item.content);
  }

  return restoredText;
}

/**
 * 检查占位符是否都成功恢复
 */
export function validateRestore(text) {
  const unrecoveredTokens = text.match(/§§MD\d+§§/g);

  if (!unrecoveredTokens) {
    return {
      success: true,
      unrecoveredTokens: []
    };
  }

  return {
    success: false,
    unrecoveredTokens: [...new Set(unrecoveredTokens)]
  };
}

/**
 * 打印占位符信息，方便调试
 */
export function printPlaceholders(placeholders) {
  if (!placeholders || placeholders.length === 0) {
    console.log("没有需要保护的 Markdown 内容。");
    return;
  }

  console.log("\n已保护的 Markdown 内容：");

  placeholders.forEach((item, index) => {
    console.log(`${index + 1}. ${item.type}: ${item.token}`);
  });
}