import assert from "node:assert/strict";
import test from "node:test";
import { cleanText, contentLength } from "../utils/textInput.js";
import { limitSearch } from "../utils/search.js";
import { apiErrorMessage, fetchApi } from "../utils/apiError.js";
import submitMessageOnEnter from "../utils/submitMessageOnEnter.js";
import { sendFriendMessage } from "../services/friends.js";

test("invisible characters and isolated marks cannot fill a required field", () => {
  for (const value of [null, undefined, "\u200B \t\n\uFEFF", "\u200D\u2060", "\u200F\u2800", "\u064e\u0651", "\u3164"]) {
    assert.equal(cleanText(value), "");
    assert.equal(contentLength(value), 0);
  }
  assert.equal(contentLength("  A \u00A0 B\n \tC  "), 3);
  assert.equal(contentLength("دِرَاسَة"), 5);
  assert.equal(contentLength("👨‍👩‍👧‍👦"), 1);
  assert.equal(contentLength("C++"), 3);
  assert.equal(contentLength("e\u0301"), 1);
});

test("search collapses whitespace before limiting words and handles an invisible draft", () => {
  assert.equal(limitSearch(" \u200D  \u2060 "), "");
  assert.equal(limitSearch("  React" + " ".repeat(100) + "hooks "), "React hooks ");
  assert.equal(limitSearch("مراجعة    الجبر"), "مراجعة الجبر");
});

test("invisible words do not consume the search word limit or split emoji", () => {
  assert.equal(limitSearch("React \u200b hooks"), "React hooks");
  assert.equal(limitSearch("one two \u2800 three four five six"), "one two three four five six");
  assert.equal(limitSearch(" \u200b فريق \u2060 👩‍💻 "), "فريق 👩‍💻 ");
  assert.equal(limitSearch(" ".repeat(90) + "React   hooks", 30), "React hooks");
});

test("chat preserves newlines, indentation, and joined emojis when trimming padding", async t => {
  const body = "سؤال 👩‍💻\n  const x = 1";
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, "/api/friends/7/messages");
    assert.deepEqual(JSON.parse(options.body), { content: body });
    return Response.json({ message: { id: 1 } });
  });
  await sendFriendMessage(7, "\u200B  " + body + "  \n\u200F");
});

test("Enter submits once and Shift+Enter or text composition preserves the draft", () => {
  let calls = 0;
  const dispatch = options => submitMessageOnEnter({
    key: "Enter", nativeEvent: {}, preventDefault() {},
    currentTarget: { form: { requestSubmit() { calls++; } } },
    ...options,
  });
  dispatch({ shiftKey: true });
  dispatch({ nativeEvent: { isComposing: true } });
  dispatch({ keyCode: 229 });
  dispatch({ repeat: true });
  assert.equal(calls, 0);
  dispatch({});
  assert.equal(calls, 1);
});

test("connection errors have actionable messages without retrying or swallowing cancellations", async t => {
  const mock = t.mock.method(globalThis, "fetch", async () => { throw new TypeError("Failed to fetch"); });
  await assert.rejects(fetchApi("/test"), /try again/i);
  assert.equal(mock.mock.callCount(), 1);
  mock.mock.mockImplementation(async () => { throw new DOMException("Cancelled", "AbortError"); });
  await assert.rejects(fetchApi("/test"), { name: "AbortError" });
  assert.equal(apiErrorMessage({ error: [{ message: {} }] }, "Fallback"), "Fallback");
});
