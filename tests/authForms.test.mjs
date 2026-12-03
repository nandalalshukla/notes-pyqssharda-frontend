import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import test from "node:test";
import ts from "typescript";
import * as validators from "../lib/validators/auth.zod.ts";
import { safeAuthReturnTo } from "../lib/authRedirect.ts";

const asDefault = (value) => ({ __esModule: true, default: value });

function form(filename, initial, { failure, storedEmail, returnedUser } = {}) {
  const calls = [], routes = [], errors = [], successes = [], verified = [];
  const storage = new Map(storedEmail ? [["verifyEmail", storedEmail]] : []);
  const sessionStorage = {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
    removeItem: (key) => storage.delete(key),
  };
  const submit = async (data) => {
    calls.push(data);
    if (failure) throw failure;
    return { data: { data: { user: returnedUser } } };
  };
  let hook = 0;
  const dependencies = {
    react: {
      useState: (value) => [hook++ === 0 ? initial : value, () => {}],
      useEffect: () => {},
      useSyncExternalStore: (_subscribe, getSnapshot) => getSnapshot(),
    },
    "react/jsx-runtime": { jsx: (type, props) => ({ type, props }), jsxs: (type, props) => ({ type, props }) },
    "next/navigation": { useRouter: () => ({ push: (path) => routes.push(path), replace: (path) => routes.push(path) }) },
    "react-hot-toast": { toast: { error: (value) => errors.push(value), success: (value) => successes.push(value) } },
    "react-icons/fi": { FiEye: () => null, FiEyeOff: () => null },
    "@/components/ui": { Input: "input", Button: "button" },
    "@/lib/api/user/auth.api": { register: submit, forgotPassword: submit, verifyEmail: submit, resendOtp: submit },
    "@/stores/user/authStore": asDefault((selector) => selector({
      login: submit,
      completeEmailVerification: (user) => {
        if (user.isEmailVerified !== true) throw new Error("Email verification was not confirmed");
        verified.push(user);
      },
    })),
    "@/lib/utils/errorHandler": {
      getApiError: (error) => ({ code: error.code, message: error.message }),
      getErrorMessage: (error) => error.message,
    },
    "@/lib/validators/auth.zod": validators,
    "@/lib/authRedirect": { safeAuthReturnTo },
  };
  const { outputText } = ts.transpileModule(readFileSync(new URL(`../components/forms/${filename}.tsx`, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  });
  const exports = {};
  runInNewContext(outputText, {
    exports, sessionStorage, window: {},
    require(name) { assert.ok(Object.hasOwn(dependencies, name), `Unexpected dependency ${name}`); return dependencies[name]; },
  });
  const component = exports.default({ nextPath: "/library" });
  const onSubmit = component.props.children.props.onSubmit;
  return { submit: () => onSubmit({ preventDefault() {} }), calls, routes, errors, successes, storage, verified };
}

const password = "StrongPassword123";
const signup = { name: "Test Person", username: "testperson", password, confirmPassword: password };

test("login, signup and recovery forms submit normalized root and subdomain addresses", async () => {
  for (const email of [" Person@SHARDA.AC.IN ", " Person@UG.SHARDA.AC.IN ", " Person@PG.SHARDA.AC.IN ", " Person@RESEARCH.SHARDA.AC.IN "]) {
    for (const [filename, initial] of [
      ["loginForm", { email, password }], ["registerForm", { ...signup, email }], ["forgotPswd", email],
    ]) {
      const h = form(filename, initial);
      await h.submit();
      assert.equal(h.calls.length, 1, filename);
      assert.equal(h.calls[0].email, email.trim().toLowerCase());
      assert.deepEqual(h.errors, []);
      if (filename === "registerForm") {
        assert.equal(h.storage.get("verifyEmail"), email.trim().toLowerCase());
        assert.deepEqual(h.routes, ["/auth/verify-email"]);
      }
    }
  }
});

test("forms reject external and deceptive domains before calling the API", async () => {
  for (const email of ["person@gmail.com", "person@fakesharda.ac.in", "person@sharda.ac.in.evil.com", "person@pg-.sharda.ac.in"]) {
    for (const [filename, initial] of [
      ["loginForm", { email, password }], ["registerForm", { ...signup, email }], ["forgotPswd", email],
    ]) {
      const h = form(filename, initial);
      await h.submit();
      assert.equal(h.calls.length, 0);
      assert.equal(h.errors.length, 1);
    }
  }
});

test("unverified login routes to OTP without showing sign-in success; other 403s do not", async () => {
  for (const code of ["EMAIL_NOT_VERIFIED", "ACCOUNT_DEACTIVATED"]) {
    const h = form("loginForm", { email: " Person@PG.SHARDA.AC.IN ", password }, {
      failure: { code, message: "Please verify your email before logging in" },
    });
    await h.submit();
    assert.deepEqual(h.successes, []);
    assert.deepEqual(h.routes, code === "EMAIL_NOT_VERIFIED" ? ["/auth/verify-email"] : []);
    if (code === "EMAIL_NOT_VERIFIED") assert.equal(h.storage.get("verifyEmail"), "person@pg.sharda.ac.in");
  }
});

test("the OTP form signs in only a verified response and keeps pending state after failure", async () => {
  for (const isEmailVerified of [false, true]) {
    const h = form("verifyEmailForm", "123456", {
      storedEmail: "person@pg.sharda.ac.in", returnedUser: { _id: "person", isEmailVerified },
    });
    await h.submit();
    assert.equal(h.verified.length, isEmailVerified ? 1 : 0);
    assert.equal(h.storage.has("verifyEmail"), !isEmailVerified);
    assert.deepEqual(h.routes, isEmailVerified ? ["/"] : []);
    assert.equal(h.successes.length, isEmailVerified ? 1 : 0);
  }
  const h = form("verifyEmailForm", "abc", { storedEmail: "person@pg.sharda.ac.in" });
  await h.submit();
  assert.equal(h.calls.length, 0);
  assert.equal(h.errors.length, 1);
});
