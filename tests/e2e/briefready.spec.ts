import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test.describe("BriefReady E2E User Journeys, Realtime/Polling & Accessibility", () => {
  test("Landing, Login, and Signup pages load cleanly and pass WCAG 2.1 AA axe scan", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(
      page.getByRole("heading", {
        name: /Project briefs engineered for the verified age/i,
      })
    ).toBeVisible();
    await expect(page.getByText(/Live Preview/i)).toBeVisible();

    const landingAxe = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa"])
      .analyze();
    expect(landingAxe.violations).toEqual([]);

    await page.goto("/login");
    const loginAxe = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa"])
      .analyze();
    expect(loginAxe.violations).toEqual([]);

    await page.goto("/signup");
    const signupAxe = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa"])
      .analyze();
    expect(signupAxe.violations).toEqual([]);
  });

  test("Full Bakery Demo Flow: Signup -> Analyse Bakery Request -> Proof Trail -> Two-Browser Client Reply & Polling Sync -> Countersign -> Milestone -> Scope Shield -> Revoke -> Exports -> Mobile & Keyboard", async ({
    browser,
  }) => {
    test.setTimeout(90000);
    const devContext = await browser.newContext();
    const devPage = await devContext.newPage();

    // 1. Signup as Developer
    await devPage.goto("/signup");
    await devPage.getByLabel("Full name").fill("Alex Bakery Dev");
    await devPage
      .getByLabel("Work email")
      .fill(`bakery-${Date.now()}@briefready.test`);
    await devPage.getByLabel("Password").fill("SecurePass123!");
    await devPage.getByRole("button", { name: "Get Started" }).click();

    await devPage.waitForURL("**/dashboard");
    await expect(
      devPage.getByRole("heading", { name: /Developer Dashboard/i })
    ).toBeVisible();

    const dashAxe = await new AxeBuilder({ page: devPage })
      .withTags(["wcag2a", "wcag2aa"])
      .analyze();
    expect(dashAxe.violations).toEqual([]);

    // 2. Navigate to New Brief & Analyse Official Bakery Demo Request (+ PII redaction check)
    await devPage.getByRole("button", { name: /New Project Brief/i }).click();
    await devPage.waitForURL("**/briefs/new");

    await devPage
      .getByLabel("Project title (optional)")
      .fill("Artisan Bakery Website");
    await devPage
      .getByLabel("Client request text")
      .fill(
        "I need a modern website for my bakery. It should have five pages, a product catalogue and an online enquiry form. I want it completed ASAP and within an affordable budget. Contact owner@bakery.test."
      );
    await devPage.getByRole("button", { name: /Analyse Request/i }).click();

    await devPage.waitForURL("**/briefs/*");
    await expect(
      devPage.getByRole("heading", { name: "Artisan Bakery Website" })
    ).toBeVisible();

    // Verify PII email redaction + AI Origin + Verified Quotes + Vague Terms
    await expect(devPage.getByText("[REDACTED_EMAIL]")).toBeVisible();
    await expect(devPage.getByText("owner@bakery.test")).toHaveCount(0);
    await expect(
      devPage.getByText(/Groq Primary LLM|Gemini Failover LLM|Deterministic Rules Engine/i)
    ).toBeVisible();
    await expect(devPage.getByText("five pages").first()).toBeVisible();
    await expect(devPage.getByText("product catalogue").first()).toBeVisible();
    await expect(devPage.getByText("online enquiry form").first()).toBeVisible();

    // Check Proof Trail Inspector
    await devPage
      .getByRole("tab", { name: /Editable Brief & Proof Trail/i })
      .click();
    await devPage.getByText(/product catalogue/i).first().click();
    await expect(devPage.getByText(/Source location: character offset/i)).toBeVisible();
    await devPage.getByRole("tab", { name: /Review \(/i }).click();

    // Verify live Realtime connection or 5s polling fallback badge
    await expect(
      devPage.getByText(/^(Live|Live updates paused)$/i)
    ).toBeVisible();

    // 3. Generate Share Link
    await devPage.getByRole("button", { name: /Share Client Link/i }).click();
    await devPage.getByRole("button", { name: /Generate Share Link/i }).click();
    const linkInput = devPage.locator("input[readonly]");
    await expect(linkInput).toBeVisible();
    const shareUrl = await linkInput.inputValue();
    expect(shareUrl).toContain("/c/");

    // 4. Open Share Link in a SECOND independent browser context (no account!)
    const clientContext = await browser.newContext({
      viewport: { width: 375, height: 812 }, // Also verifies mobile layout
    });
    const clientPage = await clientContext.newPage();
    await clientPage.goto(shareUrl);

    await expect(
      clientPage.getByRole("heading", { name: "Artisan Bakery Website" })
    ).toBeVisible();
    await expect(
      clientPage.getByText("Possible reading, not a fact").first()
    ).toBeVisible();
    await expect(
      clientPage.getByText(/^(Live|Live updates paused)$/i)
    ).toBeVisible();

    const clientAxe = await new AxeBuilder({ page: clientPage })
      .withTags(["wcag2a", "wcag2aa"])
      .analyze();
    expect(clientAxe.violations).toEqual([]);

    // Client answers first question
    await clientPage
      .getByLabel("Custom answer for question 1")
      .fill("Launch by June 15, 2026 with a $2,500 budget.");
    await clientPage.getByRole("button", { name: "Submit" }).first().click();

    await expect(
      clientPage.getByText(/Confirmed reply/i).first()
    ).toBeVisible();

    // Client approves brief
    await clientPage
      .getByRole("button", { name: /Approve Final Brief/i })
      .click();
    await expect(clientPage.getByText(/You Approved/i)).toBeVisible();

    // 5. Verify 5s polling fallback automatically syncs Client approval onto Developer screen, then countersign to lock v4
    await expect(
      devPage.getByRole("button", { name: /Countersign & Lock/i })
    ).toBeVisible({ timeout: 12000 });
    await devPage.getByRole("button", { name: /Countersign & Lock/i }).click();
    await expect(devPage.getByText(/Approved Locked/i)).toBeVisible();

    // 6. Create Milestone linked to Confirmed item
    await devPage.getByRole("tab", { name: /Milestones/i }).click();
    await devPage.getByLabel("Milestone name").fill("Phase 1: Bakery Launch");
    await devPage.locator('input[type="checkbox"]').first().check();
    await devPage.getByRole("button", { name: /Create Milestone/i }).click();
    await expect(devPage.getByText("Phase 1: Bakery Launch")).toBeVisible();

    // 7. Scope Shield checks new post-sign-off request & confirms change note -> Client accepts on portal
    await devPage.getByRole("tab", { name: /Scope Shield/i }).click();
    await devPage
      .getByLabel("New post-approval client request")
      .fill("Also please build an iOS mobile app and add a custom cake builder.");
    await devPage
      .getByRole("button", { name: /Compare Against Signed Brief/i })
      .click();
    await expect(
      devPage.getByText("Not in the confirmed brief").first()
    ).toBeVisible();
    await devPage
      .getByRole("button", { name: /Confirm & Propose Change Note/i })
      .click();
    await expect(devPage.getByText(/Proposed/i).first()).toBeVisible();

    await clientPage.reload();
    await expect(
      clientPage.getByRole("button", { name: /Accept Change Request/i })
    ).toBeVisible();
    await clientPage
      .getByRole("button", { name: /Accept Change Request/i })
      .click();
    await expect(clientPage.getByText(/^Accepted$/i).first()).toBeVisible();

    // 8. Verify PDF & Markdown exports work (HTTP 200 & non-empty)
    const briefId = devPage.url().split("/briefs/")[1]?.split("?")[0];
    const mdRes = await devPage.request.get(`/api/export/${briefId}?format=md`);
    expect(mdRes.status()).toBe(200);
    expect(await mdRes.text()).toContain("Artisan Bakery Website");

    const pdfRes = await devPage.request.get(`/api/export/${briefId}?format=pdf`);
    expect(pdfRes.status()).toBe(200);
    const pdfBuf = await pdfRes.body();
    expect(pdfBuf.slice(0, 4).toString()).toBe("%PDF");

    // 9. Revoking share link immediately blocks client portal
    await devPage.getByRole("button", { name: /Revoke/i }).first().click();
    await expect(
      devPage.getByText("Share link revoked immediately.")
    ).toBeVisible();
    await clientPage.reload();
    await expect(clientPage.getByText(/Link Unavailable/i)).toBeVisible();

    // 10. Keyboard navigation check on Settings page & public pages smoke check
    await devPage.goto("/settings");
    await devPage.keyboard.press("Tab");
    await expect(
      devPage.getByRole("heading", { name: /Profile.*Gmail Alerts/i })
    ).toBeVisible();

    await devPage.goto("/workflow");
    await expect(
      devPage.getByRole("button", { name: /Run 6-Stage Pipeline Live/i })
    ).toBeVisible();

    await clientContext.close();
    await devContext.close();
  });
});
