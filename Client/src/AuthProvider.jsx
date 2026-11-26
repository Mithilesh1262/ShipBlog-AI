import { useMemo, useState } from 'react'
import { AuthContext, LEGACY_TOKEN_KEY, TOKEN_KEY, USER_KEY } from './authContext.js'

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY) || localStorage.getItem(LEGACY_TOKEN_KEY))
  const [user, setUser] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(USER_KEY) || 'null')
    } catch {
      return null
    }
  })

  const value = useMemo(() => ({
    token,
    user,
    signIn(nextToken, nextUser) {
      localStorage.setItem(TOKEN_KEY, nextToken)
      localStorage.removeItem(LEGACY_TOKEN_KEY)
      localStorage.setItem(USER_KEY, JSON.stringify(nextUser))
      setToken(nextToken)
      setUser(nextUser)
    },
    signOut() {
      localStorage.removeItem(TOKEN_KEY)
      localStorage.removeItem(LEGACY_TOKEN_KEY)
      localStorage.removeItem(USER_KEY)
      setToken(null)
      setUser(null)
    },
  }), [token, user])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
