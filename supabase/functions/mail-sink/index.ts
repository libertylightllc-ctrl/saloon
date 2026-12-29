// Local stand-in for Resend's email API (the local stack's EMAIL_ENDPOINT). Answers like Resend does, with an id.
// Never deployed to the hosted project; there plan-alert talks to Resend.
Deno.serve(async (req) => {
  const mail = (await req.json().catch(() => null)) as { from?: string; to?: string[]; subject?: string; tags?: { name: string; value: string }[] } | null;
  if (!mail?.to?.length || !mail.subject) return new Response(JSON.stringify({ message: 'missing to or subject' }), { status: 422 });
  // Resend's own rule for tags, and ours: an email to a salon owner comes from the team, every other one from no-reply@.
  if (mail.tags?.some((t) => !/^[A-Za-z0-9_-]{1,256}$/.test(t.name) || !/^[A-Za-z0-9_-]{1,256}$/.test(t.value))) return new Response('{}', { status: 422 });
  if (mail.from !== (mail.tags?.length ? 'Team Saloqo <hello@saloqo.com>' : 'Saloqo <no-reply@saloqo.com>')) return new Response('{}', { status: 422 });
  console.log(`mail-sink: "${mail.subject}" to ${mail.to.join(', ')}`);
  return new Response(JSON.stringify({ id: crypto.randomUUID() }), { headers: { 'Content-Type': 'application/json' } });
});
