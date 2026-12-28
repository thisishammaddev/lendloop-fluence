// Clerk JWT template "convex" must exist in the Clerk dashboard.
// Set CLERK_JWT_ISSUER_DOMAIN in Convex env (e.g. https://your-app.clerk.accounts.dev).
export default {
  providers: [
    {
      domain: process.env.CLERK_JWT_ISSUER_DOMAIN,
      applicationID: "convex",
    },
  ],
};
