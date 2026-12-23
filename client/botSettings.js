import { auth } from "./firebase-init.js";

const API = "https://api.acetyl.cc/v1/bots";
let view = 0;

async function api(method, path, body) {
    const res = await fetch(API + path, {
        method,
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${await auth.currentUser.getIdToken()}`
        },
        body: body && JSON.stringify(body)
    });
    const data = await res.json();
    if (!res.ok && res.status !== 404) throw new Error(data.error || "Request failed");
    return { status: res.status, data };
}

function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}

function row(label, ...controls) {
    const item = el("div", "setting-item");
    const right = el("span");
    right.style.cssText = "display:flex;gap:8px;align-items:center;justify-content:flex-end;min-width:0;";
    right.append(...controls);
    item.append(el("span", "", label), right);
    return item;
}

function button(text, onClick, danger) {
    const node = el("button", "msg-join-voice-btn", text);
    node.type = "button";
    node.style.margin = "0";
    if (danger) node.style.color = "#f2555a";
    node.addEventListener("click", onClick);
    return node;
}

function valueBox(value, onClick) {
    const wrap = el("span");
    wrap.tabIndex = 0;
    wrap.setAttribute("role", "button");
    wrap.title = "Click to edit";
    wrap.style.cssText = "cursor:pointer;min-width:0;";
    const select = el("select");
    select.append(el("option", "", value));
    select.tabIndex = -1;
    select.style.cssText = "pointer-events:none;max-width:220px;";
    wrap.append(select);
    wrap.addEventListener("click", onClick);
    wrap.addEventListener("keydown", e => {
        if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onClick();
        }
    });
    return wrap;
}

async function copySecret(label, value) {
    try {
        await navigator.clipboard.writeText(value);
        alert(`${label} copied to clipboard. It won't be shown again:\n\n${value}`);
    } catch (err) {
        console.error(err);
    }
}

const toTrigger = text => {
    const value = text?.trim().toLowerCase();
    return value ? (value.startsWith("/") ? value : `/${value}`) : null;
};

export async function openBotSettings(code, serverName, onBack) {
    const current = ++view;
    const body = document.getElementById("botSettingsBody");
    document.getElementById("botServerName").textContent = serverName;
    document.getElementById("botBackBtn").onclick = onBack;
    body.replaceChildren(row("Loading..."));

    let webhookSecret = null;

    const run = async action => {
        webhookSecret = null;
        try {
            await action();
        } catch (err) {
            alert(`Bot settings: ${err.message}`);
        }
        if (current === view) await render();
    };
    const patch = change => run(() => api("PATCH", `/${code}`, change));
    const saveCommand = (trigger, reply) => api("POST", `/${code}/commands`, { trigger, reply });
    const deleteCommand = trigger => api("DELETE", `/${code}/commands/${encodeURIComponent(trigger)}`);

    async function render() {
        try {
            const { status, data: bot } = await api("GET", `/${code}`);
            const commands = status === 404 ? [] : (await api("GET", `/${code}/commands`)).data.commands;
            if (current !== view) return;

            if (status === 404) {
                body.replaceChildren(row("This server has no bot yet", button("Create Bot", () => {
                    const name = prompt("Name your new bot:")?.trim();
                    if (name) run(() => api("POST", "", { serverCode: code, name, welcomeMessage: "Welcome {user}!" }));
                })));
                return;
            }

            const toggle = el("input");
            toggle.type = "checkbox";
            toggle.checked = !!bot.enabled;
            toggle.addEventListener("change", () => patch({ enabled: toggle.checked }));
            const enabledRow = el("label", "setting-item");
            enabledRow.append(el("span", "", "Bot Enabled"), toggle);

            const commandRows = commands.map(({ trigger, reply }) => row("Command",
                valueBox(trigger, () => {
                    const next = toTrigger(prompt("Command:", trigger));
                    if (!next || next === trigger) return;
                    if (commands.some(c => c.trigger === next)) return alert("That command already exists.");
                    run(async () => {
                        await saveCommand(next, reply);
                        await deleteCommand(trigger);
                    });
                }),
                valueBox(reply, () => {
                    const next = prompt(`Reply for ${trigger} ({user} = sender):`, reply)?.trim();
                    if (next) run(() => saveCommand(trigger, next));
                }),
                button("Delete", () => {
                    if (confirm(`Delete ${trigger}?`)) run(() => deleteCommand(trigger));
                }, true)
            ));

            const webhookItems = [
                valueBox(bot.webhook_url || "Off", () => {
                    const url = prompt("Webhook URL (https://...). Empty = off:", bot.webhook_url || "");
                    if (url === null) return;
                    run(async () => {
                        if (!url.trim()) return api("DELETE", `/${code}/webhook`);
                        const { data } = await api("POST", `/${code}/webhook`, { url });
                        webhookSecret = data.secret;
                    });
                })
            ];

            if (webhookSecret) {
                const secretToCopy = webhookSecret;
                const copySecretBtn = button("Copy Signing Secret", async () => {
                    await navigator.clipboard.writeText(secretToCopy);
                    copySecretBtn.textContent = "Copied";
                });
                webhookItems.push(copySecretBtn);
            }

            body.replaceChildren(
                enabledRow,
                row("Name", valueBox(bot.name, () => {
                    const name = prompt("Bot name:", bot.name)?.trim();
                    if (name) patch({ name });
                })),
                row("Welcome Message", valueBox(bot.welcome_message || "Off", () => {
                    const welcomeMessage = prompt("Welcome message ({user} = new member, empty = off):", bot.welcome_message || "");
                    if (welcomeMessage !== null) patch({ welcomeMessage });
                })),
                el("hr"),
                ...commandRows,
                row("Add a Command", button("Add Command", () => {
                    const trigger = toTrigger(prompt("New command (e.g. /ping):"));
                    if (!trigger) return;
                    if (commands.some(c => c.trigger === trigger)) return alert("That command already exists.");
                    const reply = prompt(`Reply for ${trigger} ({user} = sender):`)?.trim();
                    if (reply) run(() => saveCommand(trigger, reply));
                })),
                el("hr"),
                row("Bot Token",
                    button("Create / Reset", () => {
                        if (!confirm("Create a new token? Any old token stops working.")) return;
                        run(async () => {
                            const { data } = await api("POST", `/${code}/token`);
                            await copySecret("Token", data.token);
                        });
                    }),
                    button("Revoke", () => {
                        if (confirm("Revoke the bot token?")) run(() => api("DELETE", `/${code}/token`));
                    }, true)),
                row("Webhook URL", ...webhookItems),
                el("hr"),
                row("Delete Bot", button("Delete", () => {
                    if (confirm(`Delete ${bot.name} and all its commands?`)) run(() => api("DELETE", `/${code}`));
                }, true))
            );
        } catch (err) {
            if (current === view) body.replaceChildren(row(`Couldn't load: ${err.message}`));
        }
    }

    await render();
}