chrome.action.onClicked.addListener((tab) => {
  showTool(tab).catch((error) => showError(tab, error));
});

chrome.commands.onCommand.addListener((command, tab) => {
  if (command !== "start-picker") return;
  getOptions()
    .then((options) => startPicker(tab, options))
    .catch((error) => showError(tab, error));
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || message.type !== "START_PICKER") return false;

  startPicker(sender.tab, message.options || {})
    .then(() => sendResponse({ ok: true }))
    .catch((error) => sendResponse({ ok: false, error: error.message }));

  return true;
});

async function startPicker(tab, options) {
  tab = await resolveTab(tab);
  if (!tab || !tab.id || !tab.windowId) {
    throw new Error("没有找到当前标签页");
  }

  await injectContent(tab.id);
  await chrome.tabs.sendMessage(tab.id, { type: "COLOR_TOOL_HIDE" }).catch(() => {});
  await delay(60);

  const screenshot = await chrome.tabs.captureVisibleTab(tab.windowId, {
    format: "png"
  });

  await chrome.tabs.sendMessage(tab.id, {
    type: "COLOR_PICKER_START",
    screenshot,
    options
  });
}

async function showTool(tab) {
  tab = await resolveTab(tab);
  if (!tab || !tab.id) {
    throw new Error("没有找到当前标签页");
  }

  await injectContent(tab.id);
  await chrome.tabs.sendMessage(tab.id, {
    type: "COLOR_TOOL_SHOW",
    options: await getOptions()
  });
}

function injectContent(tabId) {
  return chrome.scripting.executeScript({
    target: { tabId },
    files: ["color-names.js", "content.js"]
  });
}

async function resolveTab(tab) {
  if (tab && tab.id) return tab;
  const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return activeTab;
}

function getOptions() {
  return new Promise((resolve) => {
    chrome.storage.sync.get({ magnifier: true, zoom: 8 }, resolve);
  });
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function showError(tab, error) {
  const tabId = tab && tab.id;
  const title = `无法启动取色器：${error.message || error}`;
  console.error(title);
  if (!tabId) return;

  chrome.action.setBadgeBackgroundColor({ tabId, color: "#B42318" });
  chrome.action.setBadgeText({ tabId, text: "!" });
  chrome.action.setTitle({ tabId, title });
  setTimeout(() => {
    chrome.action.setBadgeText({ tabId, text: "" });
    chrome.action.setTitle({ tabId, title: "开始十字取色" });
  }, 2500);
}
