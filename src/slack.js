// Posts a message to Slack using an "incoming webhook" address.
export const realSlack = {
  async post(url, text) {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    });
    if (!response.ok) throw new Error(`Slack replied ${response.status}`);
  },
};
