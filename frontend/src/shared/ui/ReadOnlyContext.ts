import { createContext, useContext } from 'react'

export const ReadOnlyContext = createContext(false)

/** True inside a ReadOnlyScope: buttons that change data turn off. */
export const useReadOnlyScope = () => useContext(ReadOnlyContext)
