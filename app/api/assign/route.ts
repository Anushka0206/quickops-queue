import { store } from "../../../lib/db";
import { handle } from "../../../lib/http";
export const dynamic = "force-dynamic";
export const POST = () => handle(() => Response.json(store().runAssignment()));
