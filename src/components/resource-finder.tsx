'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Search } from 'lucide-react';
import { categories } from '@/content/site';

export function ResourceFinder() {
  const [query, setQuery] = useState('');
  const words = query.toLocaleLowerCase().trim().split(/\s+/).filter(Boolean);
  const matches = categories.filter(({ title, description, keywords }) => {
    const searchable = `${title} ${description} ${keywords}`.toLocaleLowerCase();
    return words.every(word => searchable.includes(word));
  });

  return <section className="section container" id="resource-categories" aria-labelledby="category-title">
    <div className="section-heading section-heading-split">
      <h2 id="category-title">Browse by category</h2>
      <div className="search-field">
        <label className="sr-only" htmlFor="resource-search">Search resource categories</label>
        <Search size={19} aria-hidden="true" />
        <input type="search" autoComplete="off" id="resource-search" placeholder="Search categories" value={query} onChange={event => setQuery(event.target.value)} />
      </div>
    </div>
    <p className="sr-only" role="status">{matches.length} categories found</p>
    {matches.length ? <div className="card-grid category-grid">
      {matches.map(category => <Link className="card category-card" key={category.slug} href={`/resources/${category.slug}`}>
        <h3>{category.title}</h3><p>{category.description}</p><span className="text-link">Explore resources</span>
      </Link>)}
    </div> : <div className="empty-state"><p>No categories match “{query}”.</p><button type="button" className="button button-outline" onClick={() => setQuery('')}>Clear search</button></div>}
  </section>;
}
