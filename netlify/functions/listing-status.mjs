// Expose capability only. This is not a delivery or billing health check.
export default async () =>
  Response.json(
    { automated: Boolean(process.env.OPENAI_API_KEY && process.env.RESEND_API_KEY) },
    {
      headers: { 'Cache-Control': 'public, max-age=120' },
    },
  );
