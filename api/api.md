# Acetyl Bot API (for developers)

Bots for your own Acetyl server: welcome messages, slash commands and custom code.

## Without Code

1. Right click a server you own ➔ Bot Settings ➔ Create Bot.
2. Set a custom welcome message (`{user}` = the new member).
3. Add commands such as `/ping` ➔ bot responds `pong` (`{user}` = sender of message).

## Custom Bot Quickstart

This documentation will focus on Javascript, but you can use any language as the bot only talks to Acetyl over plain HTTPS. To start, all you need is your own Acetyl server and a free Cloudflare account.

1. Cloudflare dashboard ➔ Workers & Pages ➔ Create Application ➔ Start with Hello World! ➔ Deploy.
2. Edit code, paste the template below (this quickstart creates a basic dice rolling bot), deploy, and copy the Worker URL.
3. Go to your Acetyl Client server ➔ Bot Settings ➔ Webhook URL ➔ paste your worker url. The signing secret is copied, though you won't need it for this starter bot.
4. Send `/roll` in your server to test if your bot is working.

```js
export default {
    async fetch(request, env) {
        // If someone visits your worker url directly
        if (request.method !== "POST") return new Response("Acetyl Roll Bot");

        // Replies to a new /roll message
        const event = await request.json();
        if (event.type === "message.create" && event.text === "/roll") {
            const roll = 1 + Math.floor(Math.random() * 6);
            return Response.json({ reply: `@${event.user.username} rolled ${roll}` });
        }
        return new Response("ok");
    }
};
```

## Events

Sent as an HTTPS `POST` with a JSON body.

| Type | When | Fields |
|---|---|---|
| `member.join` | A user joins | `type`, `serverCode`, `user.uid`, `user.username`, `timestamp` |
| `message.create` | A message is sent starting with `/` | the above, plus `messageId` and `text` |

```json
{
    "type": "message.create",
    "serverCode": "abc123",
    "messageId": "-0example",
    "text": "/roll",
    "user": { "uid": "USER_UID", "username": "user1234" },
    "timestamp": 1797900000000
}
```

## Replying

Answer with `{ "reply": "text" }` to send a message as your bot, or any other response to stay quiet. Replies have a max of 1,000 characters.

## Verifying signatures (optional)

1. Copy the signing secret you got from before. If you've lost it, save the webhook URL again to get a new one.
2. Go to your Cloudflare worker ➔ Settings ➔ Variables and Secrets ➔ add secret `SIGNING_SECRET` ➔ Deploy.
3. Use this worker template script to verify requests from Acetyl using your signing secret.

```js
export default {
    async fetch(request, env) {
        // If someone visits your worker url directly
        if (request.method !== "POST") return new Response("Acetyl Roll Bot");

        // Check if the request is actually from Acetyl
        const body = await request.text();
        if (!await isFromAcetyl(request, body, env.SIGNING_SECRET)) {
            return new Response("Bad signature", { status: 401 });
        }

        // Replies to a new /roll message
        const event = JSON.parse(body);
        if (event.type === "message.create" && event.text === "/roll") {
            const roll = 1 + Math.floor(Math.random() * 6);
            return Response.json({ reply: `@${event.user.username} rolled ${roll}` });
        }
        return new Response("ok");
    }
};

// Leave this part as it is
async function isFromAcetyl(request, body, secret) {
    const timestamp = request.headers.get("X-Acetyl-Timestamp");
    const signature = request.headers.get("X-Acetyl-Signature") || "";
    if (!/^[0-9a-f]{64}$/.test(signature) || !(Math.abs(Date.now() - timestamp) < 300000)) return false;
    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey(
        "raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
    const bytes = Uint8Array.from(signature.match(/../g), h => parseInt(h, 16));
    return crypto.subtle.verify("HMAC", key, bytes, encoder.encode(`${timestamp}.${body}`));
}
```

## Sending messages with a token

For messages that aren't replies to a command, such as automated reminders. Create the token in Bot Settings. Copy the bot token and use it to send messages from your bot.

```js
const response = await fetch("https://api.acetyl.cc/v1/messages", {
    method: "POST",
    headers: {
        "Content-Type": "application/json",
        Authorization: "Bot BOT_TOKEN",
    },
    body: JSON.stringify({ text: "Hello from my bot!" }),
});
console.log(response.status, await response.json());
```

After sending a message, here's what each status means.

| Status | Meaning |
|---|---|
| `201` | Posted |
| `400` | Text missing or over 1,000 characters |
| `401` | Wrong or revoked token |
| `403` | Bot off, server read-only, or bot no longer has access |
| `429` | Rate limited, try again in a minute |
| `500` | Something went wrong on Acetyl's side |

## Extra stuff

For building game functionalities in your bot, it needs to remember what happened before. You can use storage, such as Cloudflare Workers KV, which is free to use.

This bot plays count to 100. Players take turns sending `/count 1`, `/count 2` and so on. A wrong number, or going twice in a row, starts it over.

1. Cloudflare dashboard ➔ Storage & Databases ➔ Workers KV ➔ Create a namespace.
2. Go to your Worker ➔ Bindings ➔ add a KV namespace binding named `GAMES`.
3. Paste the code below and deploy, just like in the quickstart.

```js
export default {
    async fetch(request, env) {
        if (request.method !== "POST") return new Response("Acetyl Count Bot");

        const event = await request.json();
        const match = event.type === "message.create" && /^\/count (\d+)$/.exec(event.text);
        if (!match) return new Response("ok");

        const number = Number(match[1]);
        const key = `count:${event.serverCode}`; // one game per server

        // Load the game, or start at 0
        const game = await env.GAMES.get(key, "json") || { count: 0, player: "" };
        const correct = number === game.count + 1 && event.user.uid !== game.player;

        if (correct && number < 100) {
            await env.GAMES.put(key, JSON.stringify({ count: number, player: event.user.uid }));
            return new Response("ok");
        } else {
            // Someone won or slipped up, so start over
            await env.GAMES.delete(key);
            if (correct) {
                return Response.json({ reply: `🎉 @${event.user.username} reached 100!` });
            } else {
                return Response.json({ reply: `@${event.user.username} broke the count. Start again with /count 1` })
            }
        }
    }
};
```

## Limits

- One bot per server, three bots per owner. No bots in Public or Announcements.
- Bot name: 24 characters. Welcome message: 500.
- 50 commands per bot. Commands must start with `/` plus up to 20 characters.
- About 20 command messages and token sends per minute, per server.
- About 5 new-member events per minute.
- DMs are never sent to bots. No events in read-only servers.

## Security

- Keep tokens and signing secrets out of GitHub and browser code.
- Leaked token: Create / Reset in Bot Settings. Leaked signing secret: save the webhook URL again.