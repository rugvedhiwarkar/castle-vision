import { createBrowserRouter, Navigate, redirect } from 'react-router'
import { SignInGate } from '@/features/entry/SignInGate'
import { WELCOME_PATH } from '@/features/onboarding/paths'
import { NEW_SET_PATH, setPath, WOODPECKER_PATH } from '@/features/woodpecker/paths'
import { AppLayout, type RouteHandle } from './AppLayout'
import { RouteError } from './RouteError'

export const router = createBrowserRouter(
  [
    {
      // Outside the shell: the welcome has no top bar.
      path: WELCOME_PATH,
      errorElement: <RouteError />,
      lazy: async () => ({
        Component: (await import('@/features/onboarding/WelcomePage')).WelcomePage,
      }),
    },
    {
      path: '/',
      element: <AppLayout />,
      errorElement: <RouteError />,
      children: [
        {
          element: <SignInGate />,
          errorElement: <RouteError />,
          children: [
            {
              path: 'signed-in',
              lazy: async () => ({
                Component: (await import('@/features/entry/SignedInPage')).SignedInPage,
              }),
            },
            {
              index: true,
              // A new player is welcomed first; a page they asked for by address always opens.
              loader: async () =>
                (await (await import('@/features/onboarding/gate')).shouldShowWelcome())
                  ? redirect(WELCOME_PATH)
                  : null,
              lazy: async () => ({
                Component: (await import('@/features/home/HomePage')).HomePage,
              }),
            },
            {
              path: 'train',
              lazy: async () => {
                const [{ HubPage }, { TRAIN_HUB }] = await Promise.all([
                  import('./HubPage'),
                  import('./sections'),
                ])
                return { element: <HubPage hub={TRAIN_HUB} /> }
              },
            },
            {
              path: 'analyse',
              lazy: async () => {
                const [{ HubPage }, { ANALYSE_HUB }] = await Promise.all([
                  import('./HubPage'),
                  import('./sections'),
                ])
                return { element: <HubPage hub={ANALYSE_HUB} /> }
              },
            },
            {
              path: 'coordinates',
              lazy: async () => ({
                Component: (await import('@/features/coordinates/CoordinateTrainer')).CoordinateTrainer,
              }),
            },
            {
              path: 'puzzles',
              lazy: async () => ({
                Component: (await import('@/features/tactics/pages/TrainerPage')).TrainerPage,
              }),
            },
            {
              path: 'daily',
              lazy: async () => ({
                Component: (await import('@/features/tactics/daily/DailyPage')).DailyPage,
              }),
            },
            {
              path: 'puzzles/themes',
              lazy: async () => ({
                Component: (await import('@/features/tactics/pages/ThemesPage')).ThemesPage,
              }),
            },
            {
              path: 'puzzles/storm',
              lazy: async () => ({
                Component: (await import('@/features/tactics/storm/StormPage')).StormPage,
              }),
            },
            {
              path: 'puzzles/dashboard',
              lazy: async () => ({
                Component: (await import('@/features/tactics/dashboard/DashboardPage')).DashboardPage,
              }),
            },
            {
              path: 'puzzles/mistakes',
              lazy: async () => ({
                Component: (await import('@/features/tactics/mistakes/MistakesPage')).MistakesPage,
              }),
            },
            // Puzzles lived under /tactics before they got sub-pages.
            { path: 'tactics', element: <Navigate to="/puzzles/themes" replace /> },
            { path: 'tactics/train', element: <Navigate to="/puzzles" replace /> },
            {
              path: 'puzzles/woodpecker',
              lazy: async () => ({
                Component: (await import('@/features/woodpecker/pages/WoodpeckerHomePage'))
                  .WoodpeckerHomePage,
              }),
            },
            {
              path: 'puzzles/woodpecker/new',
              lazy: async () => ({
                Component: (await import('@/features/woodpecker/pages/NewSetPage')).NewSetPage,
              }),
            },
            {
              path: 'puzzles/woodpecker/:setId',
              lazy: async () => ({
                Component: (await import('@/features/woodpecker/pages/WoodpeckerSessionPage'))
                  .WoodpeckerSessionPage,
              }),
            },
            // Woodpecker had its own menu, and before that lived under Tactics.
            { path: 'woodpecker', element: <Navigate to={WOODPECKER_PATH} replace /> },
            { path: 'woodpecker/new', element: <Navigate to={NEW_SET_PATH} replace /> },
            {
              path: 'woodpecker/:setId',
              loader: ({ params }) => redirect(setPath(params['setId'] ?? '')),
            },
            {
              path: 'tactics/woodpecker/:setId',
              loader: ({ params }) => redirect(setPath(params['setId'] ?? '')),
            },
            {
              path: 'courses',
              lazy: async () => ({
                Component: (await import('@/features/courses/CoursesPage')).CoursesPage,
              }),
            },
            {
              path: 'endgames',
              lazy: async () => ({
                Component: (await import('@/features/endgames/pages/EndgamesPage')).EndgamesPage,
              }),
            },
            {
              path: 'endgames/review',
              lazy: async () => ({
                Component: (await import('@/features/endgames/pages/ReviewPage')).ReviewPage,
              }),
            },
            {
              path: 'endgames/:endingId/drills',
              lazy: async () => ({
                Component: (await import('@/features/endgames/pages/DrillsPage')).DrillsPage,
              }),
            },
            {
              path: 'endgames/:endingId',
              lazy: async () => ({
                Component: (await import('@/features/endgames/pages/PlayoutPage')).PlayoutPage,
              }),
            },
            {
              path: 'opening-practice',
              lazy: async () => ({
                Component: (await import('@/features/principles/pages/OpeningPracticePage'))
                  .OpeningPracticePage,
              }),
            },
            {
              path: 'opening-practice/review',
              lazy: async () => ({
                Component: (await import('@/features/principles/pages/ReviewPage')).ReviewPage,
              }),
            },
            {
              path: 'opening-practice/:rule/exercises',
              lazy: async () => ({
                Component: (await import('@/features/principles/pages/RuleExercisesPage')).RuleExercisesPage,
              }),
            },
            {
              path: 'opening-practice/:rule/play',
              lazy: async () => ({
                Component: (await import('@/features/principles/pages/PlayoutPage')).PlayoutPage,
              }),
            },
            { path: 'openings', element: <Navigate to="/courses" replace /> },
            {
              path: 'openings/review',
              lazy: async () => ({
                Component: (await import('@/features/openings/pages/ReviewPage')).ReviewPage,
              }),
            },
            {
              path: 'openings/explorer',
              lazy: async () => ({
                Component: (await import('@/features/openings/explorer/ExplorerPage')).ExplorerPage,
              }),
            },
            // Course pages moved from /openings to /courses when courses other than openings arrived.
            {
              path: 'openings/:courseId',
              loader: ({ params, request }) =>
                redirect(`/courses/${params['courseId'] ?? ''}${new URL(request.url).search}`),
            },
            {
              path: 'openings/:courseId/drill',
              loader: ({ params, request }) =>
                redirect(`/courses/${params['courseId'] ?? ''}/drill${new URL(request.url).search}`),
            },
            {
              path: 'openings/:courseId/learn/:chapterId',
              loader: ({ params, request }) =>
                redirect(
                  `/courses/${params['courseId'] ?? ''}/learn/${params['chapterId'] ?? ''}${new URL(request.url).search}`,
                ),
            },
            {
              path: 'courses/:courseId',
              lazy: async () => {
                const [{ CoursePage }, { courseLoader }] = await Promise.all([
                  import('@/features/openings/pages/CoursePage'),
                  import('@/features/openings/pages/courseLoader'),
                ])
                return { Component: CoursePage, loader: courseLoader }
              },
            },
            {
              path: 'courses/:courseId/drill',
              lazy: async () => {
                const [{ DrillPage }, { courseLoader }] = await Promise.all([
                  import('@/features/openings/pages/DrillPage'),
                  import('@/features/openings/pages/courseLoader'),
                ])
                return { Component: DrillPage, loader: courseLoader }
              },
            },
            {
              path: 'courses/:courseId/drafts/:draftId',
              lazy: async () => {
                const [{ DraftPage }, { draftLoader }] = await Promise.all([
                  import('@/features/openings/pages/DraftPage'),
                  import('@/features/openings/pages/courseLoader'),
                ])
                return { Component: DraftPage, loader: draftLoader }
              },
            },
            {
              path: 'courses/:courseId/test/:chapterId',
              lazy: async () => ({
                Component: (await import('@/features/endgames/pages/TestPage')).TestPage,
              }),
            },
            {
              path: 'courses/:courseId/exercises/:chapterId',
              lazy: async () => ({
                Component: (await import('@/features/principles/pages/ChapterExercisesPage'))
                  .ChapterExercisesPage,
              }),
            },
            {
              path: 'courses/:courseId/practice/:chapterId',
              lazy: async () => ({
                Component: (await import('@/features/middlegame/pages/ChapterPracticePage'))
                  .ChapterPracticePage,
              }),
            },
            {
              path: 'courses/:courseId/basics/:chapterId',
              lazy: async () => ({
                Component: (await import('@/features/basics/pages/BasicsPracticePage')).BasicsPracticePage,
              }),
            },
            {
              path: 'courses/:courseId/basics-review',
              lazy: async () => ({
                Component: (await import('@/features/basics/pages/BasicsReviewPage')).BasicsReviewPage,
              }),
            },
            {
              path: 'courses/:courseId/motif-review',
              lazy: async () => ({
                Component: (await import('@/features/middlegame/pages/MotifReviewPage')).MotifReviewPage,
              }),
            },
            {
              path: 'position-playout',
              lazy: async () => ({
                Component: (await import('@/features/middlegame/pages/PositionPlayoutPage'))
                  .PositionPlayoutPage,
              }),
            },
            {
              path: 'courses/:courseId/learn/:chapterId',
              lazy: async () => {
                const [{ LessonPage }, { lessonLoader }] = await Promise.all([
                  import('@/features/openings/pages/LessonPage'),
                  import('@/features/openings/pages/courseLoader'),
                ])
                return { Component: LessonPage, loader: lessonLoader }
              },
            },
            {
              path: 'lichess/callback',
              lazy: async () => ({
                Component: (await import('@/features/lichess/LichessCallbackPage')).LichessCallbackPage,
              }),
            },
            {
              path: 'games',
              handle: { wide: true } satisfies RouteHandle,
              lazy: async () => ({
                Component: (await import('@/features/games/GamesPage')).GamesPage,
              }),
            },
            {
              path: 'games/:gameId',
              handle: { wide: true } satisfies RouteHandle,
              lazy: async () => ({
                Component: (await import('@/features/games/GameReviewPage')).GameReviewPage,
              }),
            },
            {
              path: 'analysis',
              lazy: async () => ({
                Component: (await import('@/features/analysis/AnalysisPage')).AnalysisPage,
              }),
            },
            {
              path: 'play',
              lazy: async () => ({
                Component: (await import('@/features/play/PlayPage')).PlayPage,
              }),
            },
            {
              path: 'plan',
              lazy: async () => ({
                Component: (await import('@/features/plan/PlanPage')).PlanPage,
              }),
            },
            {
              path: 'stats',
              lazy: async () => ({
                Component: (await import('@/features/stats/StatsPage')).StatsPage,
              }),
            },
            {
              path: 'profile',
              lazy: async () => ({
                Component: (await import('@/features/profiles/ProfilePage')).ProfilePage,
              }),
            },
            {
              // The owner's view of anonymous usage; reachable by its address only, and answered to the owner only.
              path: 'owner',
              lazy: async () => ({
                Component: (await import('@/features/owner/OwnerStatsPage')).OwnerStatsPage,
              }),
            },
            {
              path: 'privacy',
              lazy: async () => ({
                Component: (await import('@/features/community/PrivacyPage')).PrivacyPage,
              }),
            },
            {
              path: 'about',
              lazy: async () => ({
                Component: (await import('@/features/about/AboutPage')).AboutPage,
              }),
            },
            {
              path: 'preferences',
              lazy: async () => ({
                Component: (await import('@/features/preferences/PreferencesPage')).PreferencesPage,
              }),
            },
            {
              path: '*',
              loader: () => {
                throw new Response('Not Found', { status: 404 })
              },
            },
          ],
        },
      ],
    },
  ],
  { basename: import.meta.env.BASE_URL },
)
