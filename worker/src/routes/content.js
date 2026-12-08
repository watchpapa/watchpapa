import { Hono } from "hono";
import { browse } from "./content/browse.js";
import { details } from "./content/details.js";
import { personal } from "./content/personal.js";
import { reference } from "./content/reference.js";

// /api/content/*: public and edge-cached, except for what the user's own lists
// are sent to.

export const content = new Hono();

content.route("/", details);
content.route("/", browse);
content.route("/", reference);
content.route("/", personal);
