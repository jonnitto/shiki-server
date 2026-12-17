import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import os from "node:os";
import test from "node:test";

const url = `http://${os.hostname()}:${process.env.PORT || 8090}/`;

function request(body, headers = { "Content-Type": "application/json" }) {
    return fetch(url, { method: "POST", headers, body });
}

test("highlights code with default language and theme", async () => {
    const response = await request(JSON.stringify({ code: "  const answer = 42;  " }));
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type"), /^application\/json/);
    assert.equal(response.headers.get("access-control-allow-origin"), "*");
    const result = await response.json();
    assert.equal(result.code, "const answer = 42;");
    assert.match(result.html, /<pre class="shiki vitesse-dark/);
    assert.match(result.html, /answer/);
    assert.equal(typeof result.colors.default.fg, "string");
    assert.equal(typeof result.colors.default.bg, "string");
    assert.equal(result.colors.dark, null);
});

test("highlights Neos Fusion with light and dark themes and a custom class", async () => {
    const payload = JSON.parse(await readFile(new URL("./payload.json", import.meta.url), "utf8"));
    const response = await request(JSON.stringify(payload));
    assert.equal(response.status, 200);
    const result = await response.json();
    assert.equal(result.code, payload.code.trim());
    assert.match(result.html, /<pre class="[^"]*my-custom-class/);
    assert.match(result.html, /Neos/);
    assert.equal(typeof result.colors.default.fg, "string");
    assert.equal(typeof result.colors.default.bg, "string");
    assert.equal(typeof result.colors.dark.fg, "string");
    assert.equal(typeof result.colors.dark.bg, "string");
});

for (const [name, body, message] of [
    ["missing code", {}, /must provide a code key/],
    ["unsupported language", { code: "test", lang: "not-a-language" }, /language not-a-language is not supported/],
    ["unsupported theme", { code: "test", theme: "not-a-theme" }, /theme not-a-theme is not supported/],
    ["unsupported dark theme", { code: "test", themeDark: "not-a-theme" }, /theme not-a-theme is not supported/],
]) {
    test(`rejects ${name}`, async () => {
        const response = await request(JSON.stringify(body));
        assert.equal(response.status, 500);
        assert.match(await response.text(), message);
    });
}

test("rejects malformed JSON", async () => {
    const response = await request("{");
    assert.equal(response.status, 400);
    assert.match(await response.text(), /SyntaxError/);
});

test("rejects requests without a JSON content type", async () => {
    const response = await request("{}", { "Content-Type": "text/plain" });
    assert.equal(response.status, 500);
    assert.match(await response.text(), /Content-Type must be set to application\/json/);
});
