/**
 * Help A to Z, part 4: the help answers in Help & support without AI when it can (an article, a "not yet"), then the
 * free AI (Groq, then the Cloudflare backup), then a person. Locally the ai-sink stand-in plays both AIs; a question
 * with "groq down" is refused by the Groq stand-in as used up.
 */
import { admin, createOwner } from './support/api';
import { expect, test } from './support/fixtures';
import { id, openMore, ownerOn, tab } from './support/ui';

test('an article answers without AI, is rated and opens; "not yet" asks for the feature; the backup AI gives a tip', async ({
  page,
  mode,
}) => {
  const owner = await createOwner(mode);
  await ownerOn(page, mode, owner.email, owner.password);
  await tab(page, 'more');
  await openMore(page, 'support');
  const answers = id(page, 'support-message-assistant');

  // 1. An article, no AI: labelled as the help, rated, and opens the article.
  await id(page, 'support-input').fill('How do I add a staff member?');
  await id(page, 'support-send').click();
  await expect(answers.first()).toContainText('Saloqo Help');
  await expect(answers.first()).not.toContainText('(AI)');
  await page.locator('[data-testid$="-rate-yes"]').first().click();
  await expect(page.locator('[data-testid$="-rate-thanks"]').first()).toBeVisible();
  await expect
    .poll(async () => {
      const { data } = await admin
        .from('help_feedback')
        .select('article_id, helped, message_id')
        .eq('business_id', owner.businessId);
      return data?.map((r) => [r.article_id, r.helped, r.message_id !== null]);
    })
    .toEqual([['add-staff', true, true]]);

  // 2. Something Saloqo doesn't have: the honest answer and Ask For This Feature.
  await id(page, 'support-input').fill('Can Saloqo send SMS reminders?');
  await id(page, 'support-send').click();
  await expect(answers.nth(1)).toContainText('WhatsApp');
  await page.locator('[data-testid^="chat-help-"][data-testid$="-ask"]').last().click();
  await expect
    .poll(async () => {
      const { data } = await admin
        .from('help_feature_requests')
        .select('feature')
        .eq('business_id', owner.businessId);
      return data?.map((r) => r.feature);
    })
    .toEqual(['sms_reminders']);

  // 3. Groq used up: the Cloudflare backup answers, here with a labelled General Tip; both calls are saved.
  await id(page, 'support-input').fill('groq down: ideas to bring customers back');
  await id(page, 'support-send').click();
  await expect(answers.nth(2)).toContainText('General Tip: Send a thank-you message');
  const { data: thread } = await admin
    .from('support_threads')
    .select('id')
    .eq('business_id', owner.businessId)
    .single()
    .throwOnError();
  const { data: calls } = await admin
    .from('support_ai_calls')
    .select('provider, status')
    .eq('thread_id', thread!.id)
    .order('created_at');
  expect(calls?.map((c) => `${c.provider} ${c.status}`)).toEqual(['groq 429', 'cloudflare 200']);
});
