import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type {
  LibraryRoot,
  LibraryStats,
  ModelFile,
  ScanProgress,
  ThemeMode
} from '@shared/types'
import { VIEWABLE_FORMATS } from '@shared/types'
import { FileBrowser } from './components/FileBrowser'
import { BrowseTools, SIZE_MAX, SIZE_MIN, type ViewMode } from './components/BrowseTools'
import {
  DEFAULT_FILTERS,
  FilterBar,
  filtersActive,
  readSort,
  type Filters
} from './components/FilterBar'
import { DetailPanel } from './components/DetailPanel'
import { DuplicatesView } from './components/DuplicatesView'
import { QueueView } from './components/QueueView'
import { CollectionsView } from './components/CollectionsView'
import { CollectionPicker } from './components/CollectionPicker'
import { ContextMenu, type MenuItem } from './components/ContextMenu'
import { ShortcutsDialog } from './components/ShortcutsDialog'
import { GridSkeleton } from './components/Skeleton'
import { Toaster } from './components/Toaster'
import { DialogHost } from './components/DialogHost'
import { Logo, LogoMark } from './components/Logo'
import { UpdateFoot } from './components/UpdateFoot'
import {
  CloseIcon,
  CollectionsIcon,
  CopyIcon,
  CubeIcon,
  DuplicateIcon,
  FolderOpenIcon,
  FolderPlusIcon,
  HeartIcon,
  KeyboardIcon,
  LibraryIcon,
  MonitorIcon,
  MoonIcon,
  OpenIcon,
  PencilIcon,
  PrinterIcon,
  RefreshIcon,
  SearchIcon,
  SidebarIcon,
  SunIcon,
  TrashIcon
} from './components/icons'
import { ActionsContext, type FileActions } from './lib/actions'
import { confirmDialog, promptDialog } from './lib/dialog'
import { isTyping, overlayOpen } from './lib/keys'
import { applyTheme, readTheme } from './lib/theme'
import { toast } from './lib/toast'
import { formatBytes, formatCount, plural, relativeTime } from './lib/format'

// three.js solo se carga la primera vez que se abre el visor.
const Viewer3D = lazy(() => import('./components/Viewer3D'))

type View = 'library' | 'favorites' | 'collections' | 'queue' | 'duplicates'

const NAV: { id: View; Icon: typeof LibraryIcon; label: string }[] = [
  { id: 'library', Icon: LibraryIcon, label: 'Biblioteca' },
  { id: 'favorites', Icon: HeartIcon, label: 'Favoritos' },
  { id: 'collections', Icon: CollectionsIcon, label: 'Colecciones' },
  { id: 'queue', Icon: PrinterIcon, label: 'Cola' },
  { id: 'duplicates', Icon: DuplicateIcon, label: 'Duplicados' }
]

const THEMES: Record<ThemeMode, { next: ThemeMode; label: string; Icon: typeof SunIcon }> = {
  system: { next: 'light', label: 'Tema: el del sistema', Icon: MonitorIcon },
  light: { next: 'dark', label: 'Tema: claro', Icon: SunIcon },
  dark: { next: 'system', label: 'Tema: oscuro', Icon: MoonIcon }
}

function readActiveRoot(): number | null {
  const v = localStorage.getItem('activeRootId')
  return v && v !== 'null' ? Number(v) : null
}

function readCardSize(): number {
  const v = Number(localStorage.getItem('cardSize'))
  return v >= SIZE_MIN && v <= SIZE_MAX ? v : 176
}

export function App() {
  const [roots, setRoots] = useState<LibraryRoot[]>([])
  const [stats, setStats] = useState<LibraryStats | null>(null)
  const [queueCount, setQueueCount] = useState(0)
  const [files, setFiles] = useState<ModelFile[]>([])
  const [progress, setProgress] = useState<ScanProgress | null>(null)
  const [query, setQuery] = useState('')
  const [filters, setFilters] = useState<Filters>(() => ({ ...DEFAULT_FILTERS, sort: readSort() }))
  const [activeRootId, setActiveRootId] = useState<number | null>(readActiveRoot)
  const [view, setView] = useState<View>('library')
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [panelId, setPanelId] = useState<number | null>(null)
  const [docked, setDocked] = useState(false)
  const [loading, setLoading] = useState(true)
  const [version, setVersion] = useState('')
  const [busy, setBusy] = useState(false)
  const [cardSize, setCardSize] = useState(readCardSize)
  const [mode, setMode] = useState<ViewMode>(() =>
    localStorage.getItem('viewMode') === 'list' ? 'list' : 'grid'
  )
  const [slim, setSlim] = useState(() => localStorage.getItem('slimSidebar') === 'true')
  const [theme, setTheme] = useState<ThemeMode>(readTheme)

  const [viewing, setViewing] = useState<ModelFile | null>(null)
  const [collecting, setCollecting] = useState<ModelFile[] | null>(null)
  const [menu, setMenu] = useState<{ x: number; y: number; items: MenuItem[] } | null>(null)
  const [help, setHelp] = useState(false)
  const [dropping, setDropping] = useState(false)
  const searchRef = useRef<HTMLInputElement>(null)

  const onlyFavorites = view === 'favorites'
  // Los favoritos se miran en conjunto, sea cual sea la biblioteca elegida.
  const scopeRoot = onlyFavorites ? null : activeRootId
  const reqRef = useRef({ query, filters, scopeRoot, onlyFavorites })
  reqRef.current = { query, filters, scopeRoot, onlyFavorites }
  const reqSeq = useRef(0)

  /* ---- Datos ---------------------------------------------------- */

  const refreshRoots = useCallback(async () => {
    setRoots(await window.api.listRoots())
  }, [])

  const refreshFiles = useCallback(async () => {
    const seq = ++reqSeq.current
    const { query: q, filters: f, scopeRoot: rootId, onlyFavorites: fav } = reqRef.current
    const res = await window.api.listFiles({
      ...f,
      query: q,
      rootId,
      onlyFavorites: fav,
      limit: 100000
    })
    // Descarta respuestas que llegan tarde, de una búsqueda ya superada.
    if (seq === reqSeq.current) setFiles(res.items)
  }, [])

  const refreshMeta = useCallback(async () => {
    await Promise.all([
      window.api.getStats(reqRef.current.scopeRoot).then(setStats),
      window.api.listQueue().then((q) => setQueueCount(q.filter((i) => !i.printed).length))
    ])
  }, [])

  const refreshAll = useCallback(async () => {
    await Promise.all([refreshRoots(), refreshMeta(), refreshFiles()])
    setLoading(false)
  }, [refreshRoots, refreshMeta, refreshFiles])

  useEffect(() => {
    void refreshAll()
    void window.api.appVersion().then(setVersion)

    let t: ReturnType<typeof setTimeout> | undefined
    const offChanged = window.api.onLibraryChanged(() => {
      clearTimeout(t)
      t = setTimeout(() => void refreshAll(), 300)
    })
    const offProgress = window.api.onScanProgress((p) => {
      setProgress(p)
      if (p.phase === 'done' || p.phase === 'walking') void refreshRoots()
    })
    return () => {
      offChanged()
      offProgress()
      clearTimeout(t)
    }
  }, [refreshAll, refreshRoots])

  // Recarga lista + stats al cambiar búsqueda, filtros o ámbito.
  useEffect(() => {
    const t = setTimeout(() => {
      void refreshFiles()
      void refreshMeta()
    }, 140)
    return () => clearTimeout(t)
  }, [query, filters, scopeRoot, onlyFavorites, refreshFiles, refreshMeta])

  useEffect(() => {
    localStorage.setItem('cardSize', String(cardSize))
    localStorage.setItem('activeRootId', String(activeRootId))
    localStorage.setItem('viewMode', mode)
    localStorage.setItem('slimSidebar', String(slim))
    localStorage.setItem('sort', filters.sort)
  }, [cardSize, activeRootId, mode, slim, filters.sort])

  /* ---- Panel de detalle ----------------------------------------- */

  // La tarjeta se marca al instante; el panel espera a que pase el margen de un
  // doble clic y la rejilla solo se estrecha cuando ya está colocado. Así el
  // segundo clic nunca cae sobre otra tarjeta.
  const panelOpen = panelId != null
  useEffect(() => {
    if (selectedId == null || panelOpen) {
      setPanelId(selectedId)
      return
    }
    const t = setTimeout(() => setPanelId(selectedId), 220)
    return () => clearTimeout(t)
  }, [selectedId, panelOpen])
  useEffect(() => {
    if (!panelOpen) {
      setDocked(false)
      return
    }
    const t = setTimeout(() => setDocked(true), 320)
    return () => clearTimeout(t)
  }, [panelOpen])

  const closePanel = useCallback(() => setSelectedId(null), [])
  const goTo = useCallback((v: View) => {
    setView(v)
    setSelectedId(null)
  }, [])

  /* ---- Bibliotecas ---------------------------------------------- */

  const addRoot = useCallback(async () => {
    setBusy(true)
    try {
      const added = await window.api.addRoot()
      if (added) {
        setActiveRootId(added.id)
        goTo('library')
        await refreshAll()
      }
    } finally {
      setBusy(false)
    }
  }, [refreshAll, goTo])

  const dropFolders = async (list: FileList): Promise<void> => {
    const paths = [...list].map((f) => window.api.pathForFile(f)).filter(Boolean)
    const added = (await Promise.all(paths.map((p) => window.api.addRootPath(p)))).filter(
      (r) => r != null
    )
    if (added.length === 0) {
      toast('Suelta una carpeta, no archivos sueltos', 'danger')
      return
    }
    toast(
      added.length === 1
        ? `Biblioteca “${added[0].label}” añadida`
        : `${added.length} bibliotecas añadidas`,
      'success'
    )
    setActiveRootId(added.length === 1 ? added[0].id : null)
    goTo('library')
    await refreshAll()
  }

  const removeRoot = async (r: LibraryRoot): Promise<void> => {
    const ok = await confirmDialog({
      title: `¿Quitar “${r.label}”?`,
      message:
        'Tus archivos no se tocan, pero se pierden los favoritos, las notas y las colecciones de sus modelos.',
      confirmLabel: 'Quitar',
      danger: true
    })
    if (!ok) return
    await window.api.removeRoot(r.id)
    if (activeRootId === r.id) setActiveRootId(null)
    setSelectedId(null)
    toast(`Biblioteca “${r.label}” quitada`)
    await refreshAll()
  }

  const renameRoot = async (r: LibraryRoot): Promise<void> => {
    const next = await promptDialog({
      title: 'Renombrar biblioteca',
      defaultValue: r.label,
      confirmLabel: 'Guardar'
    })
    if (next && next !== r.label) {
      await window.api.renameRoot(r.id, next)
      await refreshRoots()
    }
  }

  const openLibrary = (rid: number | null): void => {
    setActiveRootId(rid)
    goTo('library')
  }

  const rootMenu = (e: React.MouseEvent, r: LibraryRoot): void => {
    e.preventDefault()
    setMenu({
      x: e.clientX,
      y: e.clientY,
      items: [
        {
          label: 'Reescanear',
          icon: <RefreshIcon size={15} plain />,
          run: () => void window.api.rescanRoot(r.id)
        },
        {
          label: 'Abrir carpeta',
          icon: <FolderOpenIcon size={15} plain />,
          run: () => void window.api.openFile(r.path)
        },
        { label: 'Renombrar', icon: <PencilIcon size={15} />, run: () => void renameRoot(r) },
        {
          label: 'Quitar de la biblioteca',
          icon: <TrashIcon size={15} plain />,
          danger: true,
          sep: true,
          run: () => void removeRoot(r)
        }
      ]
    })
  }

  /* ---- Acciones sobre archivos ---------------------------------- */

  const actions = useMemo<FileActions>(() => {
    const a: FileActions = {
      open: (f) => void window.api.openFile(f.path),
      view3d: setViewing,
      favorite: async (fs, on) => {
        const ids = new Set(fs.map((f) => f.id))
        // Optimista: el corazón responde sin esperar al refresco.
        setFiles((cur) => cur.map((f) => (ids.has(f.id) ? { ...f, favorite: on } : f)))
        await window.api.setFavorite([...ids], on)
      },
      queue: async (fs) => {
        await window.api.queueFiles(fs.map((f) => f.id))
        toast(
          fs.length === 1 ? `“${fs[0].name}” en la cola` : `${formatCount(fs.length)} modelos en la cola`,
          'success'
        )
      },
      collect: setCollecting,
      trash: async (fs) => {
        const n = await window.api.trashFiles(fs.map((f) => f.id))
        if (n === 0) return false
        toast(
          fs.length === 1
            ? `“${fs[0].name}” movido a la papelera`
            : `${plural(n, 'archivo movido', 'archivos movidos')} a la papelera`
        )
        setSelectedId((cur) => (fs.some((f) => f.id === cur) ? null : cur))
        return true
      },
      menu: (e, fs) => {
        e.preventDefault()
        const one = fs.length === 1 ? fs[0] : null
        const allFav = fs.every((f) => f.favorite)
        const items: MenuItem[] = []
        if (one) {
          items.push({
            label: 'Abrir',
            hint: 'Intro',
            icon: <OpenIcon size={15} plain />,
            run: () => a.open(one)
          })
          if (VIEWABLE_FORMATS.includes(one.format))
            items.push({
              label: 'Ver en 3D',
              hint: 'Espacio',
              icon: <CubeIcon size={15} />,
              run: () => a.view3d(one)
            })
          items.push(
            {
              label: 'Ver en carpeta',
              icon: <FolderOpenIcon size={15} plain />,
              run: () => void window.api.revealInExplorer(one.path)
            },
            {
              label: 'Copiar ruta',
              icon: <CopyIcon size={15} plain />,
              run: () => {
                void window.api.copyText(one.path)
                toast('Ruta copiada')
              }
            }
          )
        }
        items.push(
          {
            label: allFav ? 'Quitar de favoritos' : 'Marcar como favorito',
            hint: 'F',
            icon: <HeartIcon size={15} filled={allFav} />,
            sep: one != null,
            run: () => void a.favorite(fs, !allFav)
          },
          {
            label: 'Añadir a la cola',
            hint: 'Q',
            icon: <PrinterIcon size={15} plain />,
            run: () => void a.queue(fs)
          },
          {
            label: 'Añadir a una colección…',
            hint: 'C',
            icon: <CollectionsIcon size={15} plain />,
            run: () => a.collect(fs)
          },
          {
            label: one ? 'Mover a la papelera' : `Mover ${formatCount(fs.length)} a la papelera`,
            hint: 'Supr',
            icon: <TrashIcon size={15} plain />,
            danger: true,
            sep: true,
            run: () => void a.trash(fs)
          }
        )
        setMenu({ x: e.clientX, y: e.clientY, items })
      }
    }
    return a
  }, [])

  /* ---- Teclado global ------------------------------------------- */

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (overlayOpen()) return
      const mod = e.ctrlKey || e.metaKey
      const key = e.key.toLowerCase()
      if ((mod && (key === 'k' || key === 'f')) || (key === '/' && !mod && !isTyping(e))) {
        e.preventDefault()
        setView((v) => (v === 'library' || v === 'favorites' ? v : 'library'))
        searchRef.current?.focus()
        searchRef.current?.select()
      } else if (mod && NAV[Number(key) - 1]) {
        e.preventDefault()
        goTo(NAV[Number(key) - 1].id)
      } else if (isTyping(e)) {
        return
      } else if (key === 'escape') {
        setSelectedId(null)
      } else if (key === '?') {
        setHelp(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [goTo])

  /* ---- Render --------------------------------------------------- */

  const walking = roots.some((r) => r.scanState === 'walking') || progress?.phase === 'walking'
  const working =
    walking ||
    ['hashing', 'thumbnails', 'metadata', 'slicing'].includes(progress?.phase ?? '') ||
    (stats != null && stats.pendingHash + stats.pendingThumb + stats.pendingMeta > 0)
  const pct =
    progress && progress.total > 0 ? Math.min(1, progress.processed / progress.total) : null

  const activeRoot = roots.find((r) => r.id === scopeRoot) ?? null
  const browsing = view === 'library' || view === 'favorites'
  const badges: Record<View, number> = {
    library: 0,
    favorites: stats?.favorites ?? 0,
    collections: 0,
    queue: queueCount,
    duplicates: stats?.duplicateGroups ?? 0
  }
  const lastScan = Math.max(0, ...(activeRoot ? [activeRoot] : roots).map((r) => r.lastScanAt ?? 0))
  const narrowed = query.trim() !== '' || filtersActive(filters)
  const shownSize = useMemo(() => files.reduce((s, f) => s + f.size, 0), [files])
  const themeInfo = THEMES[theme]

  return (
    <ActionsContext.Provider value={actions}>
      <div
        className={`app${slim ? ' slim' : ''}`}
        onDragOver={(e) => {
          if (!e.dataTransfer.types.includes('Files')) return
          e.preventDefault()
          setDropping(true)
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropping(false)
        }}
        onDrop={(e) => {
          if (!e.dataTransfer.types.includes('Files')) return
          e.preventDefault()
          setDropping(false)
          void dropFolders(e.dataTransfer.files)
        }}
      >
        <aside className="sidebar">
          <Logo />

          <nav className="nav" aria-label="Secciones">
            {NAV.map(({ id, Icon, label }, i) => (
              <button
                key={id}
                className={`side-item${view === id ? ' on' : ''}`}
                aria-current={view === id ? 'page' : undefined}
                title={slim ? label : `${label} (Ctrl+${i + 1})`}
                aria-label={label}
                onClick={() => goTo(id)}
              >
                <Icon size={17} plain />
                <span className="ellipsis">{label}</span>
                {badges[id] > 0 && <span className="count">{formatCount(badges[id])}</span>}
              </button>
            ))}
          </nav>

          <header className="side-title">
            <span>Bibliotecas</span>
            <button
              className="icon-btn"
              title="Añadir carpeta"
              aria-label="Añadir carpeta"
              onClick={addRoot}
              disabled={busy}
            >
              <FolderPlusIcon size={16} />
            </button>
          </header>
          <div className="roots">
            {roots.length > 1 && (
              <button
                className={`side-item${view === 'library' && activeRootId == null ? ' on' : ''}`}
                onClick={() => openLibrary(null)}
              >
                <span className="ellipsis">Todas</span>
                <span className="count">
                  {formatCount(roots.reduce((s, r) => s + r.fileCount, 0))}
                </span>
              </button>
            )}
            {roots.map((r) => (
              <button
                key={r.id}
                className={`side-item${view === 'library' && activeRootId === r.id ? ' on' : ''}${r.online ? '' : ' offline'}`}
                title={`${r.path}\nClic derecho para más opciones`}
                onClick={() => openLibrary(r.id)}
                onDoubleClick={() => void renameRoot(r)}
                onContextMenu={(e) => rootMenu(e, r)}
              >
                <span className="ellipsis">{r.label}</span>
                {!r.online ? (
                  <span className="count">sin conexión</span>
                ) : r.scanState === 'walking' ? (
                  <span className="spinner" aria-label="Escaneando" />
                ) : (
                  <span className="count">{formatCount(r.fileCount)}</span>
                )}
              </button>
            ))}
          </div>

          <UpdateFoot version={version} />
        </aside>

        <main className="main">
          <div className="topbar">
            <button
              className="icon-btn"
              title={slim ? 'Mostrar barra lateral' : 'Reducir barra lateral'}
              aria-label={slim ? 'Mostrar barra lateral' : 'Reducir barra lateral'}
              onClick={() => setSlim(!slim)}
            >
              <SidebarIcon size={17} />
            </button>
            <label className="search">
              <SearchIcon size={16} plain />
              <input
                ref={searchRef}
                placeholder="Buscar por nombre, carpeta o nota"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value)
                  if (!browsing) goTo('library')
                }}
                onKeyDown={(e) => {
                  if (e.key !== 'Escape') return
                  if (query) setQuery('')
                  else e.currentTarget.blur()
                }}
              />
              {query ? (
                <button
                  className="icon-btn"
                  onClick={() => setQuery('')}
                  title="Limpiar"
                  aria-label="Limpiar búsqueda"
                >
                  <CloseIcon size={13} />
                </button>
              ) : (
                <kbd>/</kbd>
              )}
            </label>
            <span className="spacer" />
            {working && (
              <span className="status" role="status">
                <span className="spinner" />
                <span className="ellipsis">{progress?.message ?? 'Trabajando…'}</span>
              </span>
            )}
            {!working && roots.length > 0 && (
              <button
                className="icon-btn"
                title={`Reescanear ${activeRoot?.label ?? 'todo'}. Último escaneo: ${relativeTime(lastScan)}`}
                aria-label="Reescanear"
                onClick={() =>
                  void (scopeRoot != null ? window.api.rescanRoot(scopeRoot) : window.api.rescanAll())
                }
              >
                <RefreshIcon size={17} />
              </button>
            )}
            <button
              className="icon-btn"
              title="Atajos de teclado (?)"
              aria-label="Atajos de teclado"
              onClick={() => setHelp(true)}
            >
              <KeyboardIcon size={18} />
            </button>
            <button
              className="icon-btn"
              title={themeInfo.label}
              aria-label={themeInfo.label}
              onClick={() => {
                applyTheme(themeInfo.next)
                setTheme(themeInfo.next)
              }}
            >
              <themeInfo.Icon size={17} />
            </button>
            {working && (
              <div className={`progress${pct == null ? ' unknown' : ''}`}>
                <div style={pct == null ? undefined : { transform: `scaleX(${pct})` }} />
              </div>
            )}
          </div>

          <div className={`stage${docked ? ' docked' : ''}`}>
            {!loading && roots.length === 0 ? (
              <div className="blank first">
                <span className="logo-mark big">
                  <LogoMark size={44} />
                </span>
                <h1>Tus modelos 3D, por fin a la vista</h1>
                <p>
                  Añade las carpetas donde los guardas: disco local, unidad externa o NAS. También
                  puedes arrastrarlas a esta ventana.
                </p>
                <button className="btn accent" onClick={addRoot} disabled={busy}>
                  <FolderPlusIcon size={16} plain />
                  Añadir carpeta
                </button>
                <p className="faint">Nada sale de tu equipo ni se mueve de sitio.</p>
              </div>
            ) : view === 'duplicates' ? (
              <DuplicatesView />
            ) : view === 'queue' ? (
              <QueueView selectedId={selectedId} onSelect={setSelectedId} />
            ) : view === 'collections' ? (
              <CollectionsView
                mode={mode}
                onMode={setMode}
                size={cardSize}
                onSize={setCardSize}
                selectedId={selectedId}
                onSelect={setSelectedId}
              />
            ) : (
              <div className="page">
                <header className="page-head">
                  <div>
                    <h1 className="ellipsis">
                      {onlyFavorites ? 'Favoritos' : (activeRoot?.label ?? 'Todos los modelos')}
                    </h1>
                    <p>
                      {plural(files.length, 'modelo', 'modelos')}
                      {narrowed && !onlyFavorites && stats
                        ? ` de ${formatCount(stats.totalFiles)}`
                        : ''}{' '}
                      · {formatBytes(shownSize)}
                    </p>
                  </div>
                  <BrowseTools
                    mode={mode}
                    onMode={setMode}
                    size={cardSize}
                    onSize={setCardSize}
                  />
                </header>
                <FilterBar
                  filters={filters}
                  onChange={setFilters}
                  formats={stats?.byFormat ?? []}
                  counts={!onlyFavorites}
                />

                {loading ? (
                  <GridSkeleton size={cardSize} />
                ) : files.length > 0 ? (
                  <FileBrowser
                    key={`${view}-${scopeRoot}`}
                    files={files}
                    mode={mode}
                    size={cardSize}
                    selectedId={selectedId}
                    onSelect={setSelectedId}
                    sort={filters.sort}
                    onSort={(sort) => setFilters((f) => ({ ...f, sort }))}
                  />
                ) : narrowed ? (
                  <div className="blank">
                    <SearchIcon size={30} plain />
                    <h2>Ningún modelo coincide</h2>
                    <p>Prueba con menos palabras o quita algún filtro.</p>
                    <button
                      className="btn"
                      onClick={() => {
                        setQuery('')
                        setFilters({ ...DEFAULT_FILTERS, sort: filters.sort })
                      }}
                    >
                      Quitar búsqueda y filtros
                    </button>
                  </div>
                ) : onlyFavorites ? (
                  <div className="blank">
                    <HeartIcon size={30} />
                    <h2>Guarda aquí los que más usas</h2>
                    <p>
                      Pulsa el corazón de un modelo, o la tecla <kbd>F</kbd> con él seleccionado.
                    </p>
                  </div>
                ) : (
                  <div className="blank">
                    <CubeIcon size={30} />
                    <h2>{walking ? 'Escaneando la carpeta…' : 'No hay modelos aquí'}</h2>
                    <p>
                      {walking
                        ? 'Los modelos irán apareciendo según se encuentren.'
                        : 'Se buscan archivos STL, 3MF, OBJ, STEP y G-code.'}
                    </p>
                  </div>
                )}
              </div>
            )}
            <DetailPanel fileId={panelId} onClose={closePanel} />
          </div>
        </main>

        {dropping && (
          <div className="drop-veil">
            <FolderPlusIcon size={34} plain />
            Suelta la carpeta para añadirla
          </div>
        )}
        {menu && <ContextMenu {...menu} onClose={() => setMenu(null)} />}
        {collecting && (
          <CollectionPicker files={collecting} onClose={() => setCollecting(null)} />
        )}
        {viewing && (
          <Suspense>
            <Viewer3D file={viewing} onClose={() => setViewing(null)} />
          </Suspense>
        )}
        {help && <ShortcutsDialog onClose={() => setHelp(false)} />}
        <Toaster />
        <DialogHost />
      </div>
    </ActionsContext.Provider>
  )
}
