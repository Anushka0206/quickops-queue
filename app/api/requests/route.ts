import { store } from "../../../lib/db";
import { handle } from "../../../lib/http";
export const dynamic = "force-dynamic";
import { validate } from "../../../lib/rules";
export const GET = () => handle(() => Response.json(store().requests()));
export const POST = (req: Request) => handle(async () => {
  let body: unknown;
  try { body = await req.json(); }
  catch { return Response.json({ error: "Body is not valid JSON." }, { status: 400 }); }
  const result = validate(body);
  if ("errors" in result) return Response.json({ error: "Validation failed.", fields: result.errors }, { status: 400 });
  return Response.json(store().create(result.value), { status: 201 });
});
