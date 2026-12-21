export async function handle(work: () => Response | Promise<Response>) {
  try { return await work(); }
  catch (e) { console.error(e); return Response.json({ error: "Server error. Try again." }, { status: 500 }); }
}
