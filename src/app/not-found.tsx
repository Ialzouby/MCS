import Link from 'next/link';

export default function NotFound() {
  return <section className="container section">
    <h1>Page unavailable</h1>
    <p className="lead">You can continue to the resource library or return to the home page.</p>
    <div className="actions"><Link className="button button-primary" href="/resource-library">Find resources</Link><Link className="button button-outline" href="/">Home</Link></div>
  </section>;
}
