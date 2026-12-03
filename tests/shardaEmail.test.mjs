import assert from "node:assert/strict";
import test from "node:test";
import { shardaEmailSchema, registerSchema, loginSchema, forgotPasswordSchema, resetPasswordSchema, verifyEmailSchema, resendOtpSchema } from "../lib/validators/auth.zod.ts";

const allowed = [
  "staff@sharda.ac.in", "student@ug.sharda.ac.in", "student@pg.sharda.ac.in",
  "researcher@research.sharda.ac.in", "staff@faculty.sharda.ac.in",
  "person@dept.research.sharda.ac.in", "first.last+notes@pg.sharda.ac.in",
  "person@1.sharda.ac.in", "person@post-grad.sharda.ac.in",
  `person@${"a".repeat(63)}.sharda.ac.in`,
  "  Person@PG.SHARDA.AC.IN  ",
];
const denied = [
  "person@gmail.com", "person@fakesharda.ac.in", "person@notsharda.ac.in",
  "person@sharda.ac.in.evil.com", "person@ug.sharda.ac.in.evil.com",
  "person@sharda-ac.in", "person@sharda.ac.inn", "person@.sharda.ac.in",
  "person@pg..sharda.ac.in", "person@-pg.sharda.ac.in", "person@pg-.sharda.ac.in",
  "person@pg_sharda.ac.in", "person@sharda.ac.in.", "person@@sharda.ac.in",
  "@sharda.ac.in", "person.sharda.ac.in", "person@", "", "sharda.ac.in",
  "person@sharda.ac.in\r\nBcc:other@example.com", "person @sharda.ac.in",
  `person@${"a".repeat(64)}.sharda.ac.in`,
  `person@${("a".repeat(60) + ".").repeat(4)}sharda.ac.in`,
];
const password = "StrongPassword123";
const payload = { name: "Test Person", username: "testperson", password, confirmPassword: password,
  otp: "123456", newPassword: password };
const schemas = [registerSchema, loginSchema, forgotPasswordSchema, resetPasswordSchema, verifyEmailSchema, resendOtpSchema];

test("every frontend auth schema accepts and normalizes the root and valid Sharda subdomains", () => {
  for (const email of allowed) {
    const expected = email.trim().toLowerCase();
    assert.equal(shardaEmailSchema.parse(email), expected);
    for (const schema of schemas) assert.equal(schema.parse({ ...payload, email }).email, expected);
  }
});

test("every frontend auth schema rejects external domains, lookalikes and malformed addresses", () => {
  for (const email of denied) {
    assert.equal(shardaEmailSchema.safeParse(email).success, false, email);
    for (const schema of schemas) assert.equal(schema.safeParse({ ...payload, email }).success, false, email);
  }
});

test("email verification requires exactly six numeric digits", () => {
  for (const otp of ["", "12345", "1234567", "abcdef", "123 45", "123.45"]) {
    assert.equal(verifyEmailSchema.safeParse({ email: allowed[0], otp }).success, false, otp);
  }
  assert.equal(verifyEmailSchema.parse({ email: allowed[0], otp: " 123456 " }).otp, "123456");
});
