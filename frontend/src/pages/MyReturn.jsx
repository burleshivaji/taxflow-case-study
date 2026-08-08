/** Convenience redirect: "My return" resolves to whichever return the current
 *  client context owns, so the sidebar link works for individuals and business
 *  owners alike without hardcoding an id. */
import { Navigate } from 'react-router-dom'
import { useApi } from '../state/useApi'
import { Card, Empty, LoadingBlock } from '../components/ui'

export default function MyReturn() {
  const { data, loading } = useApi('/returns?page_size=5')

  if (loading) return <LoadingBlock rows={5} />
  if (!data?.items?.length) {
    return (
      <div className="page">
        <Card>
          <Empty icon="return" title="No return yet" hint="Your engagement is still being set up. We'll email you when it's ready." />
        </Card>
      </div>
    )
  }

  // A business owner may hold several entities; send them to the most urgent
  // one, which is already the first row the API returns.
  return <Navigate to={data.items[0].deep_link} replace />
}
