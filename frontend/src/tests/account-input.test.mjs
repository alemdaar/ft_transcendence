import test from "node:test";
import assert from "node:assert/strict";
import { avatarError, currentPasswordError, emailError, newPasswordError } from "../utils/accountInput.js";

test("account forms reject incomplete email addresses and accept common B1 addresses", () => {
  for (const email of ["", "   ", "name@campus", "name..test@example.org", "student@.org", "me@site.c", "a".repeat(250) + "@test.org"]) {
    assert.ok(emailError(email));
  }
  for (const email of [" Student+1@Example.ORG ", "a.el-majd@student.1337.ma", "o'neil@test.org"]) {
    assert.equal(emailError(email), "");
  }
});

test("existing passwords must contain visible input even if long enough", () => {
  for (const value of ["        ", "\u200B".repeat(8), "\u2800  \u2060 \u064e  "]) {
    assert.ok(currentPasswordError(value));
  }
  assert.equal(currentPasswordError("  pass phrase  "), "");
});

test("new passwords cannot be padded to meet the minimum and confirmation stays exact", () => {
  for (const value of ["        ", "       a", "a b c d e f g", "1234567\u200b", "1234567\u00a0", "a".repeat(129)]) {
    assert.ok(newPasswordError(value, value));
  }
  for (const value of ["12345678", "  correct horse  ", "كلمة سر طويلة", "a".repeat(128)]) {
    assert.equal(newPasswordError(value, value), "");
  }
  assert.ok(newPasswordError("  correct horse  ", "correct horse"));
});

test("avatar preflight rejects unsupported, empty, oversized, corrupt and high-resolution images", async t => {
  assert.match(await avatarError({ type: "image/gif", size: 1 }), /JPEG/);
  assert.match(await avatarError({ type: "image/png", size: 0 }), /JPEG/);
  assert.match(await avatarError({ type: "image/webp", size: 3 * 1024 * 1024 + 1 }), /3 MB/);
  const file = new Blob(["image"], { type: "image/jpeg" });
  const revoked = t.mock.method(URL, "revokeObjectURL");
  t.after(() => { delete globalThis.Image; });
  let height = 4000;
  globalThis.Image = class {
    naturalWidth = 5000;
    naturalHeight = height;
    async decode() {
      if (!height) throw new Error("Image is corrupt");
    }
  };
  assert.equal(await avatarError(file), "");
  height++;
  assert.match(await avatarError(file), /20 megapixels/);
  height = 0;
  assert.match(await avatarError(file), /JPEG/);
  assert.equal(revoked.mock.callCount(), 3);
});
