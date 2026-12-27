import { createContext, useContext } from 'react'
import type { ModelFile } from '@shared/types'

/** Acciones sobre archivos que comparten rejilla, lista, panel y menú contextual. */
export interface FileActions {
  open: (f: ModelFile) => void
  view3d: (f: ModelFile) => void
  favorite: (files: ModelFile[], on: boolean) => Promise<void>
  queue: (files: ModelFile[]) => Promise<void>
  /** Abre el selector de colección para esos archivos. */
  collect: (files: ModelFile[]) => void
  /** Devuelve true si se movió alguno. */
  trash: (files: ModelFile[]) => Promise<boolean>
  menu: (e: React.MouseEvent, files: ModelFile[]) => void
}

export const ActionsContext = createContext<FileActions | null>(null)

export function useFileActions(): FileActions {
  const a = useContext(ActionsContext)
  if (!a) throw new Error('Falta <ActionsContext.Provider>')
  return a
}
