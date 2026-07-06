import fs from "fs";

export function loadTerminology(filePath = "./terminology.json") {
  try {
    if (!fs.existsSync(filePath)) {
      console.log("未找到 terminology.json，跳过术语词典。");
      return {};
    }

    const content = fs.readFileSync(filePath, "utf-8");

    if (!content.trim()) {
      return {};
    }

    return JSON.parse(content);
  } catch (error) {
    console.warn("读取 terminology.json 失败：", error.message);
    return {};
  }
}

export function buildTerminologyPrompt(terminology) {
  const entries = Object.entries(terminology);

  if (entries.length === 0) {
    return "";
  }

  const lines = entries.map(([source, target]) => {
    return `- ${source} => ${target}`;
  });

  return `
术语一致性要求：
请严格按照以下术语表翻译，不要自行改写这些术语：

${lines.join("\n")}
`;
}