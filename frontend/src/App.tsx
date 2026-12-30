import { BrandMark } from '@/components/brand/BrandMark';
import { brand } from '@/config/brand';

/**
 * Minimal application entry shell.
 * Landing/Auth and Workspace views will be mounted here in upcoming stages
 * once the design system foundation is reviewed.
 */
export default function App() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-canvas px-6 text-center">
      <BrandMark size="lg" />
      <p className="mt-3 max-w-md type-secondary">{brand.tagline}</p>
    </main>
  );
}
