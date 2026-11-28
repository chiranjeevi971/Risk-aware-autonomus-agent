const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

class BrowserManager {
  constructor() {
    this.browser = null;
    this.screenshotDir = path.resolve(__dirname, '../../../uploads/screenshots');
    if (!fs.existsSync(this.screenshotDir)) {
      fs.mkdirSync(this.screenshotDir, { recursive: true });
    }
  }

  async getBrowser() {
    if (!this.browser || !this.browser.isConnected()) {
      try {
        // Attempt launch using system Chrome channel
        this.browser = await chromium.launch({
          channel: 'chrome',
          headless: true,
          args: ['--no-sandbox', '--disable-setuid-sandbox'],
        });
      } catch (err) {
        console.warn('[BROWSER MANAGER] Chrome channel launch fallback to default Chromium:', err.message);
        this.browser = await chromium.launch({
          headless: true,
          args: ['--no-sandbox', '--disable-setuid-sandbox'],
        });
      }
    }
    return this.browser;
  }

  async createSession(userId, taskId) {
    const browser = await this.getBrowser();
    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 (RiskAwareAutonomousAgent/1.0)',
      ignoreHTTPSErrors: true,
    });

    const page = await context.newPage();
    return { context, page };
  }

  async captureScreenshot(page, taskId, actionId) {
    try {
      const filename = `${taskId}_${actionId}_${Date.now()}.png`;
      const filepath = path.join(this.screenshotDir, filename);

      const buffer = await page.screenshot({ path: filepath, fullPage: false });
      const base64 = buffer.toString('base64');

      return {
        filepath,
        filename,
        base64Data: `data:image/png;base64,${base64}`,
      };
    } catch (err) {
      console.warn('[BROWSER MANAGER] Screenshot capture warning:', err.message);
      return null;
    }
  }

  async closeBrowser() {
    if (this.browser) {
      await this.browser.close();
      this.browser = null;
    }
  }
}

module.exports = new BrowserManager();
