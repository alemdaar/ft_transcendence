export const ASCII_DIGITS = "0123456789";
export const LOWERCASE_HEX_DIGITS = ASCII_DIGITS + "abcdef";

export function containsOnlyCharacters(value: string, allowedCharacters: string): boolean {
    for (const character of value) {
        if (!allowedCharacters.includes(character)) return false;
    }
    return true;
}

export function readBearerToken(authorization: string): string | undefined {
    const parts = authorization.split(/ +/);
    if (parts.length !== 2) return undefined;

    const [scheme, token] = parts;
    if (scheme.toLowerCase() !== "bearer" || token.length === 0) return undefined;

    // Checking each character also catches whitespace inside the token.
    for (const character of token) {
        if (character.trim() === "") return undefined;
    }
    return token;
}
