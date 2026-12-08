const assert = require("node:assert/strict");
const { access, mkdtemp, rm, writeFile } = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { test } = require("node:test");
const { readBearerToken } = require("../src/lib/validation.ts");
const { profileSchema, resetPasswordSchema, verifyEmailSchema } = require("../src/schema/auth.schema.ts");

test("verification codes require six ASCII digits and preserve leading zeros", () => {
    const email = "student@student.1337.ma";
    assert.equal(verifyEmailSchema.parse({ email, code: "000123" }).code, "000123");

    for (const code of ["12345", "1234567", "12345a", "１２３４５６", "١٢٣٤٥٦", " 12345", "123456\n", 123456]) {
        assert.equal(verifyEmailSchema.safeParse({ email, code }).success, false, JSON.stringify(code));
    }

    const invalid = verifyEmailSchema.safeParse({ email, code: "12345" });
    assert.equal(invalid.success, false);
    assert.deepEqual(invalid.error.issues[0].path, ["code"]);
});

test("reset tokens require exactly 64 lowercase hexadecimal characters", () => {
    const password = "password123";
    const input = { password, confirmpassword: password };
    const validToken = "0123456789abcdef".repeat(4);
    assert.equal(resetPasswordSchema.parse({ ...input, token: validToken }).token, validToken);

    const shortToken = validToken.slice(1);
    for (const token of [shortToken, validToken + "a", "A" + shortToken, "g" + shortToken,
        "ａ" + shortToken, shortToken + "\n", validToken + "\n", 123456]) {
        assert.equal(resetPasswordSchema.safeParse({ ...input, token }).success, false, JSON.stringify(token));
    }
});

test("avatar URLs retain HTTPS parsing, normalization and length rules", () => {
    for (const [avatarUrl, expected] of [
        ["  HTTPS://exa\tmple.com/a\r\nb.webp  ", "HTTPS://example.com/ab.webp"],
        ["https:example.com", "https:example.com"],
        ["https://name:password@example.com/", "https://name:password@example.com/"],
        [null, null]
    ]) {
        assert.equal(profileSchema.parse({ avatarUrl }).avatarUrl, expected);
    }
    assert.equal(profileSchema.parse({ displayname: "Student" }).avatarUrl, undefined);

    const prefix = "https://example.com/";
    const maxLengthUrl = prefix + "a".repeat(2048 - prefix.length);
    assert.equal(profileSchema.parse({ avatarUrl: ` ${maxLengthUrl}\n` }).avatarUrl, maxLengthUrl);

    for (const avatarUrl of ["http://example.com/", "javascript:alert(1)", "data:image/webp;base64,Zg==",
        "file:///tmp/avatar.webp", "//example.com/", "https://", maxLengthUrl + "a", 42]) {
        assert.equal(profileSchema.safeParse({ avatarUrl }).success, false, String(avatarUrl));
    }

    const invalid = profileSchema.safeParse({ avatarUrl: "http://example.com/" });
    assert.equal(invalid.success, false);
    assert.deepEqual(invalid.error.issues[0].path, ["avatarUrl"]);
    assert.equal(invalid.error.issues[0].message, "Only HTTPS URLs are allowed");
});

test("Bearer parsing accepts one or more ASCII spaces and rejects whitespace inside the token", () => {
    const token = "header.payload.signature";
    for (const scheme of ["Bearer", "bearer", "bEaReR"]) {
        assert.equal(readBearerToken(`${scheme} ${token}`), token);
    }

    for (const authorization of ["", "Bearer ", "Bearer", ` Bearer ${token}`,
        `Bearer ${token} `, `Basic ${token}`, `Bearer\t${token}`]) {
        assert.equal(readBearerToken(authorization), undefined, JSON.stringify(authorization));
    }

    const whitespace = " \t\r\n\v\f\u00a0\u1680\u2000\u200a\u2028\u2029\u202f\u205f\u3000\ufeff";
    for (const character of whitespace) {
        assert.equal(readBearerToken(`Bearer header${character}.payload.signature`), undefined);
    }
    for (const scheme of ["Bearer", "bearer", "bEaReR"]) {
        assert.equal(readBearerToken(`${scheme} ${token}`), token);
        assert.equal(readBearerToken(`${scheme}  ${token}`), token);
        assert.equal(readBearerToken(`${scheme}     ${token}`), token);
    }
});

test("avatar cleanup only removes the owner's canonical UUID-v4 WebP filenames", async t => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "user-service-validation-"));
    const previousDir = process.env.AVATAR_UPLOAD_DIR;
    t.after(async () => {
        if (previousDir === undefined) delete process.env.AVATAR_UPLOAD_DIR;
        else process.env.AVATAR_UPLOAD_DIR = previousDir;
        await rm(dir, { recursive: true, force: true });
    });
    process.env.AVATAR_UPLOAD_DIR = dir;
    const { removeLocalAvatar } = require("../src/services/avatar.service.ts");

    const userId = 42;
    const base = "/auth/avatars/";
    const uuid = "123abcde-abcd-4abc-8abc-123456abcdef";
    const ownFilename = `42-${uuid}.webp`;
    const ownFile = path.join(dir, ownFilename);
    await writeFile(ownFile, "");

    for (const avatarUrl of [null, undefined, ownFilename, `https://example.com${base}${ownFilename}`,
        `${base}../avatars/${ownFilename}`, `${base}%2e%2e/${ownFilename}`, `${base}${ownFilename}?v=1`,
        `${base}${ownFilename}#image`, `${base}${ownFilename}\n`]) {
        await removeLocalAvatar(avatarUrl, userId);
        await access(ownFile);
    }

    for (const filename of [`43-${uuid}.webp`, `042-${uuid}.webp`, `42-${uuid}.WEBP`, `42-${uuid}xwebp`,
        `42-${uuid.toUpperCase()}.webp`, `42-${uuid.replace("-4", "-5")}.webp`,
        `42-${uuid.replace("-8", "-7")}.webp`, `42-${uuid.replace("-8", "-c")}.webp`,
        `42-${uuid.replace("-", "_")}.webp`, `42-${uuid.slice(1)}.webp`]) {
        const file = path.join(dir, filename);
        await writeFile(file, "");
        await removeLocalAvatar(base + filename, userId);
        await access(file);
    }

    for (const variant of "89ab") {
        const filename = `42-${uuid.replace("-8", `-${variant}`)}.webp`;
        const file = path.join(dir, filename);
        await writeFile(file, "");
        await removeLocalAvatar(base + filename, userId);
        await assert.rejects(access(file), { code: "ENOENT" });
        await removeLocalAvatar(base + filename, userId);
    }
});
