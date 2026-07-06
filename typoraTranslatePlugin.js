(() => {
  console.log("[Typora Translate Plugin] loaded");

  /**
   * ==============================
   * 插件配置区
   * ==============================
   */
  const CONFIG = {
    // 你的真实项目目录
    projectDir: "D:\\A_learn\\plugins\\plugin\\hunyuan-translate",

    // 本地翻译服务接口
    translateApi: "http://localhost:3000/translate",
    healthApi: "http://localhost:3000/health",

    // Typora 启动时是否自动启动 server.js
    autoStartServer: true,

    // 默认翻译方向：auto 表示由 server.js 根据文本自动判断方向
    defaultDirection: "auto",

    hotkeys: {
      // 翻译选中文本：自动识别方向
      translateSelection: "ctrl+alt+t",

      // 翻译当前段落：自动识别方向
      translateParagraph: "ctrl+alt+p",

      // 翻译全文：自动识别方向
      translateDocument: "ctrl+alt+d"
    },

    toast: {
      duration: 1800
    }
  };

  let isTranslating = false;
  let isStartingServer = false;
  let serverProcess = null;

  /**
   * ==============================
   * 快捷键处理
   * ==============================
   */

  function normalizeHotkey(hotkey) {
    return hotkey
      .toLowerCase()
      .replace(/\s+/g, "")
      .replace("control", "ctrl")
      .replace("cmd", "meta")
      .replace("command", "meta");
  }

  function eventToHotkey(event) {
    const keys = [];

    if (event.ctrlKey || event.metaKey) {
      keys.push("ctrl");
    }

    if (event.shiftKey) {
      keys.push("shift");
    }

    if (event.altKey) {
      keys.push("alt");
    }

    const key = event.key.toLowerCase();

    if (!["control", "shift", "alt", "meta"].includes(key)) {
      keys.push(key);
    }

    return keys.join("+");
  }

  const HOTKEYS = {
    translateSelection: normalizeHotkey(CONFIG.hotkeys.translateSelection),
    translateParagraph: normalizeHotkey(CONFIG.hotkeys.translateParagraph),
    translateDocument: normalizeHotkey(CONFIG.hotkeys.translateDocument)
  };

  /**
   * ==============================
   * 基础工具函数
   * ==============================
   */

  function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  function getClipboard() {
    try {
      const electron = window.reqnode
        ? window.reqnode("electron")
        : require("electron");

      return electron.clipboard;
    } catch (error) {
      console.error("[Typora Translate Plugin] cannot get clipboard:", error);
      return null;
    }
  }

  function getChildProcess() {
    try {
      if (window.reqnode) {
        return window.reqnode("child_process");
      }

      return require("child_process");
    } catch (error) {
      console.error("[Typora Translate Plugin] cannot get child_process:", error);
      return null;
    }
  }

  /**
   * ==============================
   * Toast 提示
   * ==============================
   */

  function createToast() {
    let toast = document.getElementById("hunyuan-translate-toast");

    if (toast) {
      return toast;
    }

    toast = document.createElement("div");
    toast.id = "hunyuan-translate-toast";

    toast.style.position = "fixed";
    toast.style.right = "24px";
    toast.style.bottom = "24px";
    toast.style.zIndex = "999999";
    toast.style.padding = "10px 16px";
    toast.style.borderRadius = "8px";
    toast.style.background = "rgba(0, 0, 0, 0.78)";
    toast.style.color = "#fff";
    toast.style.fontSize = "14px";
    toast.style.lineHeight = "1.5";
    toast.style.boxShadow = "0 4px 12px rgba(0, 0, 0, 0.2)";
    toast.style.display = "none";
    toast.style.maxWidth = "380px";
    toast.style.wordBreak = "break-word";

    document.body.appendChild(toast);

    return toast;
  }

  function showMessage(message, duration = CONFIG.toast.duration) {
    const toast = createToast();

    toast.textContent = message;
    toast.style.display = "block";

    if (toast._timer) {
      clearTimeout(toast._timer);
    }

    if (duration > 0) {
      toast._timer = setTimeout(() => {
        toast.style.display = "none";
      }, duration);
    }
  }

  /**
   * ==============================
   * 本地服务自动启动
   * ==============================
   */

  async function checkServerHealth() {
    try {
      const response = await fetch(CONFIG.healthApi, {
        method: "GET",
        cache: "no-store"
      });

      if (!response.ok) {
        return false;
      }

      const result = await response.json();

      return result && result.success === true;
    } catch (error) {
      return false;
    }
  }

  async function waitForServerReady(maxAttempts = 20, interval = 500) {
    for (let i = 0; i < maxAttempts; i++) {
      const healthy = await checkServerHealth();

      if (healthy) {
        return true;
      }

      await sleep(interval);
    }

    return false;
  }

  async function startServerIfNeeded() {
    if (!CONFIG.autoStartServer) {
      return false;
    }

    const alreadyRunning = await checkServerHealth();

    if (alreadyRunning) {
      console.log("[Typora Translate Plugin] server already running");
      return true;
    }

    if (isStartingServer) {
      showMessage("翻译服务正在启动中...", 1800);
      return false;
    }

    isStartingServer = true;

    try {
      showMessage("正在自动启动翻译服务...", 0);

      const childProcess = getChildProcess();

      if (!childProcess) {
        showMessage("无法启动翻译服务：缺少 child_process 能力。", 3500);
        return false;
      }

      serverProcess = childProcess.spawn(
        "cmd",
        ["/c", "npm run server"],
        {
          cwd: CONFIG.projectDir,
          detached: true,
          windowsHide: true,
          stdio: "ignore"
        }
      );

      serverProcess.unref();

      const ready = await waitForServerReady(20, 500);

      if (ready) {
        showMessage("翻译服务已启动。", 1800);
        console.log("[Typora Translate Plugin] server started");
        return true;
      }

      showMessage("翻译服务启动超时，请检查 server.js 或端口 3000。", 4000);
      return false;
    } catch (error) {
      console.error("[Typora Translate Plugin] start server failed:", error);
      showMessage("自动启动翻译服务失败：" + error.message, 4000);
      return false;
    } finally {
      isStartingServer = false;
    }
  }

  async function ensureServerReady() {
    const healthy = await checkServerHealth();

    if (healthy) {
      return true;
    }

    return await startServerIfNeeded();
  }

  /**
   * ==============================
   * Typora 当前段落选择
   * ==============================
   */

  function findCurrentBlock() {
    const selection = window.getSelection();

    if (!selection || selection.rangeCount === 0) {
      return null;
    }

    let node = selection.anchorNode;

    if (!node) {
      return null;
    }

    if (node.nodeType === Node.TEXT_NODE) {
      node = node.parentElement;
    }

    while (node && node.id !== "write") {
      if (
        node.matches &&
        node.matches("p, h1, h2, h3, h4, h5, h6, li, blockquote, pre, table")
      ) {
        return node;
      }

      node = node.parentElement;
    }

    return null;
  }

  function selectElementContents(element) {
    const range = document.createRange();

    range.selectNodeContents(element);

    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  }

  /**
   * ==============================
   * 翻译请求
   * ==============================
   */

  async function requestTranslate(sourceText, direction = CONFIG.defaultDirection) {
    const serverReady = await ensureServerReady();

    if (!serverReady) {
      throw new Error("翻译服务未启动。");
    }

    const response = await fetch(CONFIG.translateApi, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        text: sourceText,
        direction
      })
    });

    const result = await response.json();

    if (!response.ok || !result.success) {
      throw new Error(result.message || "翻译服务返回错误");
    }

    return result;
  }

  function getDirectionText(result) {
    if (result.sourceLanguage && result.targetLanguage) {
      return `${result.sourceLanguage} → ${result.targetLanguage}`;
    }

    return "Auto";
  }

  /**
   * ==============================
   * 翻译选中文本
   * ==============================
   */

  async function translateSelectedText(direction = CONFIG.defaultDirection) {
    if (isTranslating) {
      showMessage("正在翻译中，请稍等...", 1500);
      return;
    }

    isTranslating = true;

    try {
      showMessage("正在翻译选中文本...", 0);

      const clipboard = getClipboard();

      if (!clipboard) {
        showMessage("无法访问剪贴板。", 2500);
        return;
      }

      document.execCommand("copy");

      await sleep(200);

      const sourceText = clipboard.readText();

      if (!sourceText || sourceText.trim() === "") {
        showMessage("没有读取到选中文本，请先选中要翻译的内容。", 2500);
        return;
      }

      console.log("[Typora Translate Plugin] selected text:", sourceText);

      const result = await requestTranslate(sourceText, direction);

      clipboard.writeText(result.translatedText);

      await sleep(100);

      document.execCommand("paste");

      const directionText = getDirectionText(result);

      if (result.cached) {
        showMessage(`翻译完成（${directionText}，缓存命中）`);
      } else {
        showMessage(`翻译完成（${directionText}）`);
      }
    } catch (error) {
      console.error("[Typora Translate Plugin] translate selection failed:", error);

      if (error.message && error.message.includes("Failed to fetch")) {
        showMessage("翻译服务未启动，请检查 npm run server。", 3500);
      } else {
        showMessage("翻译失败：" + error.message, 3500);
      }
    } finally {
      isTranslating = false;
    }
  }

  /**
   * ==============================
   * 翻译当前段落
   * ==============================
   */

  async function translateCurrentParagraph(direction = CONFIG.defaultDirection) {
    if (isTranslating) {
      showMessage("正在翻译中，请稍等...", 1500);
      return;
    }

    const currentBlock = findCurrentBlock();

    if (!currentBlock) {
      showMessage("没有找到当前段落，请把光标放在要翻译的段落中。", 2500);
      return;
    }

    selectElementContents(currentBlock);

    await sleep(100);

    await translateSelectedText(direction);
  }

  /**
   * ==============================
   * 翻译全文
   * ==============================
   */

  async function translateDocument(direction = CONFIG.defaultDirection) {
    if (isTranslating) {
      showMessage("正在翻译中，请稍等...", 1500);
      return;
    }

    isTranslating = true;

    try {
      showMessage("正在读取全文...", 0);

      const clipboard = getClipboard();

      if (!clipboard) {
        showMessage("无法访问剪贴板。", 2500);
        return;
      }

      document.execCommand("selectAll");

      await sleep(200);

      document.execCommand("copy");

      await sleep(300);

      const sourceText = clipboard.readText();

      if (!sourceText || sourceText.trim() === "") {
        showMessage("没有读取到文档内容。", 2500);
        return;
      }

      console.log("[Typora Translate Plugin] document text:", sourceText);

      showMessage("正在翻译全文，内容较多时请稍等...", 0);

      const result = await requestTranslate(sourceText, direction);

      clipboard.writeText(result.translatedText);

      await sleep(150);

      document.execCommand("selectAll");

      await sleep(100);

      document.execCommand("paste");

      const directionText = getDirectionText(result);

      if (result.cached) {
        showMessage(`全文翻译完成（${directionText}，缓存命中）`, 2200);
      } else {
        showMessage(`全文翻译完成（${directionText}）`, 2200);
      }
    } catch (error) {
      console.error("[Typora Translate Plugin] translate document failed:", error);

      if (error.message && error.message.includes("Failed to fetch")) {
        showMessage("翻译服务未启动，请检查 npm run server。", 3500);
      } else {
        showMessage("全文翻译失败：" + error.message, 3500);
      }
    } finally {
      isTranslating = false;
    }
  }

  /**
   * ==============================
   * 注册快捷键
   * ==============================
   */

  window.addEventListener(
    "keydown",
    event => {
      const pressedHotkey = eventToHotkey(event);

      if (pressedHotkey === HOTKEYS.translateSelection) {
        event.preventDefault();
        event.stopPropagation();

        translateSelectedText(CONFIG.defaultDirection);
        return;
      }

      if (pressedHotkey === HOTKEYS.translateParagraph) {
        event.preventDefault();
        event.stopPropagation();

        translateCurrentParagraph(CONFIG.defaultDirection);
        return;
      }

      if (pressedHotkey === HOTKEYS.translateDocument) {
        event.preventDefault();
        event.stopPropagation();

        const confirmed = confirm(
          "确定要翻译全文吗？当前文档内容将被译文替换。建议先保存或备份。"
        );

        if (!confirmed) {
          showMessage("已取消全文翻译。", 1500);
          return;
        }

        translateDocument(CONFIG.defaultDirection);
        return;
      }
    },
    true
  );

  /**
   * ==============================
   * Typora 启动后自动检查并启动服务
   * ==============================
   */

  setTimeout(() => {
    startServerIfNeeded();
  }, 1200);

  console.log("[Typora Translate Plugin] hotkeys:", HOTKEYS);
})();