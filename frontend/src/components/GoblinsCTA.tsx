/**
 * Growth CTA back to the full Goblins product. This is a core goal of the
 * auto-grader as a growth product (product.md §6.6): make the path to Goblins
 * obvious and inviting wherever it makes sense.
 */
export function GoblinsCTA({ message }: { message?: string }) {
  return (
    <a className="goblins-cta" href="https://goblinsapp.com" target="_blank" rel="noreferrer">
      <span>{message ?? "Explore the full Goblins experience"}</span>
      <span aria-hidden>→</span>
    </a>
  )
}
