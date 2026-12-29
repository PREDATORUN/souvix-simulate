import { ArrowRight, ArrowUpRight, Box, Plus, Upload } from 'lucide-react'
import Art from './Art'
import Composer from './Composer'
import { makeScene } from './science'
import { newProject, type Project } from './project'

const featured = [
  ['pendulum', 'Simple pendulum', 'Mechanics', 'pendulum', '#a6d5ff'],
  ['projectile', 'Projectile motion', 'Kinematics', 'projectile', '#ffd18a'],
  ['wave', 'Wave motion', 'Waves', 'wave', '#f6bde0'],
  ['snell', 'Light refraction', 'Optics', 'prism', '#a8e8db'],
]
export default function Home({
  projects,
  open,
  blank,
  importFile,
}: {
  projects: Project[]
  open: (p: Project) => void
  blank: () => void
  importFile: () => void
}) {
  return (
    <main className="start page">
      <section className="welcome">
        <div className="hero">
          <h1>
            What do you
            <br />
            want to simulate?
          </h1>
          <button
            className="planet"
            title="Open the planetary system"
            aria-label="Open planetary system"
            onClick={() => open(newProject(makeScene('gravity-system')))}
          >
            <Art kind="saturn" />
          </button>
          <Composer apply={open} />
        </div>
        <button className="quick create" onClick={blank}>
          <span>
            <Plus />
          </span>
          <div>
            <Art kind="shapes" />
          </div>
          <strong>Blank scene</strong>
        </button>
        <button className="quick import" onClick={importFile}>
          <span>
            <Upload />
          </span>
          <div>
            <Art kind="folder" />
          </div>
          <strong>Import project</strong>
        </button>
      </section>
      <section>
        <div className="section-title">
          <h2>Start from a template</h2>
          <a href="#explore">
            Explore all <ArrowRight size={17} />
          </a>
        </div>
        <div className="featured">
          {featured.map(([id, name, area, art, bg]) => (
            <button key={id} style={{ background: bg }} onClick={() => open(newProject(makeScene(id)))}>
              <div className="illustration">
                <Art kind={art} />
              </div>
              <div className="feature-text">
                <span>
                  <small>{area}</small>
                  <strong>{name}</strong>
                </span>
                <span className="circle">
                  <ArrowUpRight size={20} />
                </span>
              </div>
            </button>
          ))}
        </div>
      </section>
      {!!projects.length && (
        <section>
          <div className="section-title">
            <h2>Recent projects</h2>
            <a href="#projects">
              View all <ArrowRight size={17} />
            </a>
          </div>
          <div className="recent">
            {projects.slice(0, 4).map((p) => (
              <button key={p.id} onClick={() => open(p)}>
                <Box size={21} />
                <span>{p.title}</span>
                <ArrowUpRight size={17} />
              </button>
            ))}
          </div>
        </section>
      )}
      <a className="classic-link" href="?classic">
        <Box size={18} /> Open the original 3D editor <ArrowUpRight size={16} />
      </a>
    </main>
  )
}
