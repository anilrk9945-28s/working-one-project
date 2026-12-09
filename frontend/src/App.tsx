import { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import ProtectedRoute from './components/ProtectedRoute';
import { PageLoader } from './components/Skeletons';

const LandingPage = lazy(() => import('./pages/LandingPage'));
const AboutPage = lazy(() => import('./pages/AboutPage'));
const ContactPage = lazy(() => import('./pages/ContactPage'));
const LoginPage = lazy(() => import('./pages/LoginPage'));
const RegisterPage = lazy(() => import('./pages/RegisterPage'));
const PublicClubsPage = lazy(() => import('./pages/PublicClubsPage'));
const PublicClubDetailPage = lazy(() => import('./pages/PublicClubDetailPage'));
const PublicOpportunitiesPage = lazy(() => import('./pages/PublicOpportunitiesPage'));
const CommunityActivityPage = lazy(() => import('./pages/CommunityActivityPage'));
const HistoryPage = lazy(() => import('./pages/HistoryPage'));

const StudentDashboard = lazy(() => import('./pages/student/StudentDashboard'));
const StudentProfilePage = lazy(() => import('./pages/student/StudentProfilePage'));
const StudentSkillsPage = lazy(() => import('./pages/student/StudentSkillsPage'));
const StudentCertificatesPage = lazy(() => import('./pages/student/StudentCertificatesPage'));
const StudentRecommendationsPage = lazy(() => import('./pages/student/StudentRecommendationsPage'));
const StudentSkillGapPage = lazy(() => import('./pages/student/StudentSkillGapPage'));
const StudentApplicationsPage = lazy(() => import('./pages/student/StudentApplicationsPage'));
const StudentSavedOpportunitiesPage = lazy(() => import('./pages/student/StudentSavedOpportunitiesPage'));
const StudentNotificationsPage = lazy(() => import('./pages/student/StudentNotificationsPage'));
const StudentFeedbackPage = lazy(() => import('./pages/student/StudentFeedbackPage'));

const ClubHeadDashboard = lazy(() => import('./pages/clubhead/ClubHeadDashboard'));
const ClubHeadApplicantsPage = lazy(() => import('./pages/clubhead/ClubHeadApplicantsPage'));

const AdminDashboard = lazy(() => import('./pages/admin/AdminDashboard'));
const AdminUsersPage = lazy(() => import('./pages/admin/AdminUsersPage'));
const AdminClubsPage = lazy(() => import('./pages/admin/AdminClubsPage'));
const AdminCertificatesPage = lazy(() => import('./pages/admin/AdminCertificatesPage'));
const AdminOpportunitiesPage = lazy(() => import('./pages/admin/AdminOpportunitiesPage'));
const AdminReportsPage = lazy(() => import('./pages/admin/AdminReportsPage'));

export default function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <BrowserRouter>
          <Suspense fallback={<PageLoader />}>
            <Routes>
              {/* Public Routes */}
              <Route path="/" element={<LandingPage />} />
              <Route path="/about" element={<AboutPage />} />
              <Route path="/contact" element={<ContactPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/clubs" element={<PublicClubsPage />} />
              <Route path="/clubs/:id" element={<PublicClubDetailPage />} />
              <Route path="/opportunities" element={<PublicOpportunitiesPage />} />
              <Route path="/recommendations" element={<StudentRecommendationsPage standalone />} />
              <Route path="/community" element={<CommunityActivityPage standalone />} />
              <Route path="/history" element={<HistoryPage />} />

              {/* Student Routes */}
              <Route
                path="/student"
                element={
                  <ProtectedRoute allowedRoles={['student']}>
                    <StudentDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/student/profile"
                element={
                  <ProtectedRoute allowedRoles={['student']}>
                    <StudentProfilePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/student/skills"
                element={
                  <ProtectedRoute allowedRoles={['student']}>
                    <StudentSkillsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/student/certificates"
                element={
                  <ProtectedRoute allowedRoles={['student']}>
                    <StudentCertificatesPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/student/recommendations"
                element={
                  <ProtectedRoute allowedRoles={['student']}>
                    <StudentRecommendationsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/student/skill-gaps"
                element={
                  <ProtectedRoute allowedRoles={['student']}>
                    <StudentSkillGapPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/student/applications"
                element={
                  <ProtectedRoute allowedRoles={['student']}>
                    <StudentApplicationsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/student/saved"
                element={
                  <ProtectedRoute allowedRoles={['student']}>
                    <StudentSavedOpportunitiesPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/student/notifications"
                element={
                  <ProtectedRoute allowedRoles={['student', 'club_head', 'admin']}>
                    <StudentNotificationsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/student/feedback"
                element={
                  <ProtectedRoute allowedRoles={['student', 'club_head', 'admin']}>
                    <StudentFeedbackPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/student/community"
                element={
                  <ProtectedRoute allowedRoles={['student', 'club_head', 'admin']}>
                    <CommunityActivityPage />
                  </ProtectedRoute>
                }
              />

              {/* Club Head Routes */}
              <Route
                path="/club-head"
                element={
                  <ProtectedRoute allowedRoles={['club_head']}>
                    <ClubHeadDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/club-head/applicants"
                element={
                  <ProtectedRoute allowedRoles={['club_head']}>
                    <ClubHeadApplicantsPage />
                  </ProtectedRoute>
                }
              />

              {/* Admin Routes */}
              <Route
                path="/admin"
                element={
                  <ProtectedRoute allowedRoles={['admin']}>
                    <AdminDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/users"
                element={
                  <ProtectedRoute allowedRoles={['admin']}>
                    <AdminUsersPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/clubs"
                element={
                  <ProtectedRoute allowedRoles={['admin']}>
                    <AdminClubsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/certificates"
                element={
                  <ProtectedRoute allowedRoles={['admin']}>
                    <AdminCertificatesPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/opportunities"
                element={
                  <ProtectedRoute allowedRoles={['admin']}>
                    <AdminOpportunitiesPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/reports"
                element={
                  <ProtectedRoute allowedRoles={['admin']}>
                    <AdminReportsPage />
                  </ProtectedRoute>
                }
              />

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </ToastProvider>
    </AuthProvider>
  );
}
