'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'

export default function LandingPage() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [isLogin, setIsLogin] = useState(true)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const isSupabaseConfigured = !!supabase

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!supabase) {
      // No Supabase configured - go to demo mode
      localStorage.setItem('demo_mode', 'true')
      router.push('/lobby')
      return
    }

    setLoading(true)
    setError('')

    try {
      if (isLogin) {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        })
        if (error) throw error
      } else {
        const { error } = await supabase.auth.signUp({
          email,
          password,
        })
        if (error) throw error
      }
      router.push('/lobby')
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'An error occurred')
    } finally {
      setLoading(false)
    }
  }

  // Quick demo mode - skip auth for testing
  const handleDemo = () => {
    localStorage.setItem('demo_mode', 'true')
    router.push('/lobby')
  }

  return (
    <main className="min-h-screen flex flex-col items-center justify-center p-4 bg-gradient-to-b from-dojo-bg to-black">
      {/* Logo & Title */}
      <div className="text-center mb-8">
        <h1 className="text-5xl font-bold text-white mb-2">
          Sales<span className="text-dojo-orange">Dojo</span>
        </h1>
        <p className="text-dojo-lightGray text-lg">
          LeetCode for IVD Sales
        </p>
      </div>

      {/* Tagline */}
      <div className="max-w-md text-center mb-8">
        <p className="text-gray-400 text-sm">
          Practice objection handling against brutal AI prospects.
          <br />
          Survive the OPD. Master the pitch. Win the meeting.
        </p>
      </div>

      {/* Auth Form */}
      <div className="w-full max-w-sm bg-dojo-card rounded-2xl p-6 shadow-xl">
        <form onSubmit={handleAuth} className="space-y-4">
          <div>
            <input
              type="email"
              placeholder="Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-4 py-3 bg-dojo-bg border border-gray-700 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-dojo-orange transition"
              required
            />
          </div>
          <div>
            <input
              type="password"
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-4 py-3 bg-dojo-bg border border-gray-700 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-dojo-orange transition"
              required
              minLength={6}
            />
          </div>

          {error && (
            <p className="text-dojo-red text-sm text-center">{error}</p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 bg-dojo-orange hover:bg-dojo-orangeHover text-white font-bold rounded-lg transition disabled:opacity-50"
          >
            {loading ? 'Loading...' : isLogin ? 'Enter the Dojo' : 'Create Account'}
          </button>
        </form>

        <div className="mt-4 text-center">
          <button
            onClick={() => setIsLogin(!isLogin)}
            className="text-gray-400 text-sm hover:text-white transition"
          >
            {isLogin ? "Don't have an account? Sign up" : 'Already have an account? Login'}
          </button>
        </div>

        <div className="mt-6 pt-6 border-t border-gray-700">
          <button
            onClick={handleDemo}
            className="w-full py-3 bg-dojo-card border border-gray-600 hover:border-dojo-orange text-gray-300 hover:text-white font-medium rounded-lg transition"
          >
            Try Demo Mode
          </button>
          <p className="text-xs text-gray-500 text-center mt-2">
            No account needed. Progress won't be saved.
          </p>
        </div>
      </div>

      {/* Footer */}
      <p className="mt-8 text-gray-600 text-xs">
        Built for IVD Sales Teams
      </p>
    </main>
  )
}
