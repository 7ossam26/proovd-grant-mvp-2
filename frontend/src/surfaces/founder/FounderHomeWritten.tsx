import { cropStyle } from '../../components/ShowcaseThumbnail.js';
import { WRITTEN_NO_PICTURE, type WrittenPost } from './founder-home-data.js';

/**
 * A post that is writing (a course's page, a blog post) as Live Posts draws it (the owner's frames, 2026-12-01):
 * who it is from in grey, its title, when it went up, and its own picture across the foot of the card. A post whose
 * page has no picture stands the typewriter there instead (the owner: "if there are no images use this").
 */
export function WrittenFace({ post }: { post: WrittenPost }) {
  return <>
    <span className="home-live__written">
      {post.from ? <span className="home-live__written-from">{post.from}</span> : null}
      <span className="home-live__written-title">{post.title}</span>
    </span>
    {post.date ? <span className="home-live__written-date">{post.date}</span> : null}
    {/* A picture framed by its affiliate or Admin (2026-12-01) is drawn in a band of its own that keeps it to the band. */}
    {post.picture && post.crop
      ? <span className="home-live__written-frame"><img className="home-live__written-photo" src={post.picture} alt="" draggable={false} style={cropStyle(post.crop)} /></span>
      : <img className={`home-live__written-picture${post.picture ? '' : ' is-none'}`} src={post.picture ?? WRITTEN_NO_PICTURE} alt="" draggable={false} />}
  </>;
}

/**
 * The same post as a wide card in Active posts: its picture fills the card's right side; a course is its title with
 * its school under it, in the middle of the card; anything else is its title at the top and its date at the foot.
 */
export function WrittenTile({ post, course = false }: { post: WrittenPost; course?: boolean }) {
  return <>
    <span className={`home-post__copy${course ? ' home-post__copy--course' : ''}`}>
      <span className="home-post__written-title">{post.title}</span>
      {course && post.from ? <span className="home-post__written-from">{post.from}</span> : null}
    </span>
    {!course && post.date ? <span className="home-post__written-date">{post.date}</span> : null}
    {/* Active posts' own framing (2026-12-02): its strip is tall where Live Posts' band is wide. */}
    {post.picture && post.tileCrop
      ? <span className="home-post__side-frame"><img src={post.picture} alt="" draggable={false} style={cropStyle(post.tileCrop)} /></span>
      : <img className={`home-post__side${post.picture ? '' : ' is-none'}`} src={post.picture ?? WRITTEN_NO_PICTURE} alt="" draggable={false} />}
  </>;
}
