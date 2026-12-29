import "@testing-library/jest-dom/vitest";
import { cleanup, configure } from "@testing-library/react";
import { afterEach } from "vitest";

// findBy… and waitFor give up after 1 second by default: too soon on a busy machine
configure({ asyncUtilTimeout: 10_000 });

afterEach(() => cleanup());
