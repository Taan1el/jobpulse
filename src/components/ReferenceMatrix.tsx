import type { ReferenceProfile } from '../../shared/signaldesk'

type ReferenceMatrixProps = {
  profiles: ReferenceProfile[]
}

export function ReferenceMatrix({ profiles }: ReferenceMatrixProps) {
  return (
    <section aria-labelledby="reference-heading">
      <h2 className="section-title" id="reference-heading">
        Reference sets
      </h2>
      <p className="section-description">
        Sample sets of needs, each rated for relevance by how well the tracked
        signals cover them. They are part of the sample data only.
      </p>
      <div className="reference-list">
        {profiles.map((profile) => (
          <article
            aria-label={`${profile.source}: ${profile.context}`}
            className="reference-row"
            key={profile.id}
          >
            <span className="relevance-badge">{profile.relevance} relevance</span>
            <div>
              <h3>{profile.source}</h3>
              <p className="reference-context">{profile.context}</p>
              <ul
                aria-label={`${profile.source} needs`}
                className="requirement-tags"
              >
                {profile.requirements.map((requirement) => (
                  <li key={requirement}>{requirement}</li>
                ))}
              </ul>
              <p className="reference-note">{profile.projectMove}</p>
            </div>
          </article>
        ))}
      </div>
    </section>
  )
}
