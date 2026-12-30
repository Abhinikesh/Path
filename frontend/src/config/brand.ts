/**
 * Centralized brand configuration.
 * Keep the product name, tagline, and links here so renaming the product
 * never requires hunting through components, routes, or database schemas.
 */
export const brand = {
  name: import.meta.env.VITE_APP_NAME?.trim() || 'PathPilot',
  tagline:
    import.meta.env.VITE_APP_TAGLINE?.trim() ||
    'Turn any idea, document, or goal into an actionable roadmap.',
  shortDescription:
    'Universal AI roadmap generation and execution for routines, learning, projects, and plans.',
} as const;
