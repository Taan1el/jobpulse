import { Plus } from 'lucide-react'
import type { SignalCategory, SignalSortOption } from '../../shared/signaldesk'
import { formatNumber, type RankedSignal } from '../state/scoring'
import { pluralize } from '../utils/pluralize'

type SignalListProps = {
  activeCategory: 'All' | SignalCategory
  categories: Array<'All' | SignalCategory>
  // Already filtered and in the order to show; rank is the position among all signals.
  signals: RankedSignal[]
  totalCount: number
  maxScore: number
  searchQuery: string
  sortOption: SignalSortOption
  selectedSignalId?: number
  onCategoryChange: (category: 'All' | SignalCategory) => void
  onSearchChange: (query: string) => void
  onSortChange: (sort: SignalSortOption) => void
  onIncreaseMention: (signalId: number) => void
  onSelectSignal: (signalId: number) => void
}

export function SignalList({
  activeCategory,
  categories,
  signals,
  totalCount,
  maxScore,
  searchQuery,
  sortOption,
  selectedSignalId,
  onCategoryChange,
  onSearchChange,
  onSortChange,
  onIncreaseMention,
  onSelectSignal,
}: SignalListProps) {
  return (
    <section aria-labelledby="signals-heading">
      <h2 className="board-heading" id="signals-heading">
        Signals
      </h2>
      <div className="board-bar">
        <fieldset className="tabs">
          <legend className="visually-hidden">Filter by category</legend>
          {categories.map((category) => (
            <button
              aria-pressed={category === activeCategory}
              className={category === activeCategory ? 'active' : ''}
              key={category}
              onClick={() => onCategoryChange(category)}
              type="button"
            >
              {category}
            </button>
          ))}
        </fieldset>
      </div>

      <div className="signal-controls">
        <div className="search-field">
          <label htmlFor="signal-search">Search signals</label>
          <input
            id="signal-search"
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="Filter by name, category, or evidence..."
            type="search"
            value={searchQuery}
          />
        </div>
        <div className="sort-field">
          <label htmlFor="signal-sort">Sort by</label>
          <select
            id="signal-sort"
            onChange={(event) => onSortChange(event.target.value as SignalSortOption)}
            value={sortOption}
          >
            <option value="score">Highest score</option>
            <option value="mentions">Most mentions</option>
            <option value="alphabetical">Alphabetical (A-Z)</option>
          </select>
        </div>
      </div>

      <output aria-live="polite" className="result-count" htmlFor="signal-search">
        Showing {signals.length} of {totalCount} {pluralize(totalCount, 'signal')}
      </output>

      {signals.length === 0 ? (
        <div className="empty-signals-state">
          {totalCount === 0 ? (
            <>
              <p className="empty-title">No signals yet</p>
              <p className="empty-desc">
                Add one with the New signal form, import a CSV file or import a
                workspace file.
              </p>
            </>
          ) : (
            <>
              <p className="empty-title">No matching signals</p>
              <p className="empty-desc">
                Try adjusting your search query or switching the category filter above.
              </p>
            </>
          )}
        </div>
      ) : (
        // Keyboard users need focus on this wrapper to scroll the table sideways.
        // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex, jsx-a11y/prefer-tag-over-role
        <div aria-label="Signal leaderboard table" className="table-wrapper" role="region" tabIndex={0}>
          <table aria-label="Ranked signals" className="signal-table">
            <thead>
              <tr>
                <th>Rank</th>
                <th>Signal</th>
                <th>Share of top score</th>
                <th>Score</th>
                <th>
                  <span className="visually-hidden">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {signals.map(({ signal, rank, breakdown }) => (
                <tr className={signal.id === selectedSignalId ? 'selected' : ''} key={signal.id}>
                  <td className="rank-cell">{rank}</td>
                  <td className="name-cell">
                    <button
                      aria-label={signal.name}
                      aria-pressed={signal.id === selectedSignalId}
                      className="name-btn"
                      onClick={() => onSelectSignal(signal.id)}
                      type="button"
                    >
                      {signal.name}
                    </button>
                    <span className="category-badge">{signal.category}</span>
                    <span className="formula-line">{breakdown.formula}</span>
                  </td>
                  <td className="bar-cell">
                    <span className="visually-hidden">
                      {Math.round((breakdown.score / maxScore) * 100)}% of the top score
                    </span>
                    <div aria-hidden="true" className="bar-track">
                      <div
                        className="bar-fill"
                        style={{ width: `${Math.max(2, (breakdown.score / maxScore) * 100)}%` }}
                      />
                    </div>
                  </td>
                  <td className="score-cell">{formatNumber(breakdown.score)}</td>
                  <td className="action-cell">
                    <button
                      aria-label={`Add mention for ${signal.name}`}
                      className="icon-btn"
                      onClick={() => onIncreaseMention(signal.id)}
                      title="Add mention"
                      type="button"
                    >
                      <Plus aria-hidden="true" size={16} strokeWidth={1.75} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
