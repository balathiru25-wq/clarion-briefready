import Link from 'next/link';

export default function Home() {
  return (
    <main className="p-10">
      <h1 className="text-3xl font-semibold">Clarion</h1>
      <Link href="/brief" className="mt-4 inline-block underline">Open the workspace</Link>
    </main>
  );
}
