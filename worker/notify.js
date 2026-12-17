const recipient = 'sad9798@nyu.edu';

export async function notifyOwner(env, { name, email, message }, messageId) {
  if (!env.RESEND_API_KEY || !env.RESEND_FROM_EMAIL) {
    console.error('Portfolio notification not configured', messageId);
    return;
  }

  const body = JSON.stringify({
    from: 'Sebahadin Denur Portfolio <' + env.RESEND_FROM_EMAIL + '>',
    to: [recipient],
    reply_to: email,
    subject: 'New portfolio message from ' + name,
    text: ['Name: ' + name, 'Email: ' + email, '', message].join('\n'),
  });

  // Retry transient failures once. Both attempts identify the same saved message.
  const headers = {
    'Authorization': 'Bearer ' + env.RESEND_API_KEY,
    'Content-Type': 'application/json',
    'Idempotency-Key': 'portfolio-contact/' + messageId,
  };
  for (let attempt = 0; attempt < 2; attempt++) {
    let status;
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST', headers, body, signal: AbortSignal.timeout(6000),
      });
      if (response.ok) return;
      status = response.status;
    } catch {
      // Never log request details or errors containing credentials or visitor data.
    }
    if (attempt === 0 && (!status || status === 429 || status >= 500)) {
      await new Promise(resolve => setTimeout(resolve, 1000));
      continue;
    }
    console.error('Portfolio notification failed', messageId, status ?? 'network error');
    return;
  }
}
