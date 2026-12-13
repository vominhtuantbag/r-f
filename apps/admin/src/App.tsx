import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './auth/AuthContext';
import { PermissionsProvider } from './auth/PermissionsContext';
import { RequirePermission } from './auth/RequirePermission';
import { RequireStaff } from './auth/RequireStaff';
import { DataSourceProvider } from './data/DataSourceContext';
import { AdminShell } from './layout/AdminShell';
import { AccessDenied } from './pages/AccessDenied';
import { DashboardPage } from './pages/DashboardPage';
import { DispatchPage } from './pages/DispatchPage';
import { LiveMapPage } from './pages/LiveMapPage';
import { LoginPage } from './pages/LoginPage';
import { PromoFormPage } from './pages/PromoFormPage';
import { PromosListPage } from './pages/PromosListPage';
import { CampaignFormPage } from './pages/CampaignFormPage';
import { CampaignsListPage } from './pages/CampaignsListPage';
import { EarningsPage } from './pages/EarningsPage';
import { FinanceReportsPage } from './pages/FinanceReportsPage';
import { ReferralSettingsPage } from './pages/ReferralSettingsPage';
import { ReferralsListPage } from './pages/ReferralsListPage';
import { SettingsShell } from './pages/settings/SettingsShell';
import { BrandSettingsPage } from './pages/settings/BrandSettingsPage';
import { LocalisationSettingsPage } from './pages/settings/LocalisationSettingsPage';
import { ModulesSettingsPage } from './pages/settings/ModulesSettingsPage';
import { RidesSettingsPage } from './pages/settings/RidesSettingsPage';
import { ParcelsSettingsPage } from './pages/settings/ParcelsSettingsPage';
import { SurgeSettingsPage } from './pages/settings/SurgeSettingsPage';
import { FoodDeliverySettingsPage } from './pages/settings/FoodDeliverySettingsPage';
import { MarketsSettingsPage } from './pages/settings/MarketsSettingsPage';
import { CurrenciesSettingsPage } from './pages/settings/CurrenciesSettingsPage';
import { PaymentsSettingsPage } from './pages/settings/PaymentsSettingsPage';
import { NotificationsSettingsPage } from './pages/settings/NotificationsSettingsPage';
import { EmailSettingsPage } from './pages/settings/EmailSettingsPage';
import { SmsSettingsPage } from './pages/settings/SmsSettingsPage';
import { SupportSettingsPage } from './pages/settings/SupportSettingsPage';
import { IntegrationsSettingsPage } from './pages/settings/IntegrationsSettingsPage';
import { RealtimeSettingsPage } from './pages/settings/RealtimeSettingsPage';
import { SecuritySettingsPage } from './pages/settings/SecuritySettingsPage';
import { WalletLedgerPage } from './pages/WalletLedgerPage';
import {
  DriverWithdrawalsPage,
  RestaurantWithdrawalsPage,
} from './pages/WithdrawalsListPage';
import { SupportAgentFormPage } from './pages/SupportAgentFormPage';
import { SupportPage } from './pages/SupportPage';
import { DisputesPage } from './pages/DisputesPage';
import { WebsiteFaqFormPage } from './pages/WebsiteFaqFormPage';
import { WebsitePage } from './pages/WebsitePage';
import { WebsitePageEditPage } from './pages/WebsitePageEditPage';
import { RoleFormPage } from './pages/RoleFormPage';
import { RolesListPage } from './pages/RolesListPage';
import { TeamListPage } from './pages/TeamListPage';
import { TeamMemberFormPage } from './pages/TeamMemberFormPage';
import { AuditLogPage } from './pages/AuditLogPage';
import { ProfilePage } from './pages/ProfilePage';
import { RegionFormPage } from './pages/RegionFormPage';
import { RegionsListPage } from './pages/RegionsListPage';
import { BadgeFormPage } from './pages/BadgeFormPage';
import { BadgesListPage } from './pages/BadgesListPage';
import { DocumentFormPage } from './pages/DocumentFormPage';
import { DocumentsListPage } from './pages/DocumentsListPage';
import { DriverFormPage } from './pages/DriverFormPage';
import { DriversListPage } from './pages/DriversListPage';
import { CategoriesListPage } from './pages/CategoriesListPage';
import { CategoryFormPage } from './pages/CategoryFormPage';
import { FoodDeliveryFormPage } from './pages/FoodDeliveryFormPage';
import { FoodDeliveryListPage } from './pages/FoodDeliveryListPage';
import { FoodOrdersPage } from './pages/FoodOrdersPage';
import { FoodRegionFormPage } from './pages/FoodRegionFormPage';
import { FoodRegionsListPage } from './pages/FoodRegionsListPage';
import { LevelFormPage } from './pages/LevelFormPage';
import { LevelsListPage } from './pages/LevelsListPage';
import { RestaurantFormPage } from './pages/RestaurantFormPage';
import { RestaurantsListPage } from './pages/RestaurantsListPage';
import { ReviewsPage } from './pages/ReviewsPage';
import { RiderFormPage } from './pages/RiderFormPage';
import { RidersListPage } from './pages/RidersListPage';
import { RidesPage } from './pages/RidesPage';
import { VehicleFormPage } from './pages/VehicleFormPage';
import { VehicleRequirementFormPage } from './pages/VehicleRequirementFormPage';
import { VehicleRequirementsListPage } from './pages/VehicleRequirementsListPage';
import { VehiclesListPage } from './pages/VehiclesListPage';
import { IntercityRouteFormPage } from './pages/IntercityRouteFormPage';
import { IntercityRoutesListPage } from './pages/IntercityRoutesListPage';
import { SubscriptionFormPage } from './pages/SubscriptionFormPage';
import { SubscriptionsListPage } from './pages/SubscriptionsListPage';
import { PartnerMembershipsPage } from './pages/PartnerMembershipsPage';
import { TimeSlotFormPage } from './pages/TimeSlotFormPage';
import { TimeSlotsListPage } from './pages/TimeSlotsListPage';
import { SystemHealthPage } from './pages/SystemHealthPage';

const basen = (import.meta.env.BASE_URL || '/').replace(/\/$/, '') || '/';

export default function App() {
  return (
    <AuthProvider>
      <PermissionsProvider>
        <DataSourceProvider>
          <BrowserRouter basename={basen === '/' ? undefined : basen}>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/denied" element={<AccessDenied />} />
              <Route element={<RequireStaff />}>
                <Route element={<RequirePermission />}>
                  <Route element={<AdminShell />}>
                    <Route index element={<DashboardPage />} />
                    <Route path="dispatch" element={<DispatchPage />} />
                    <Route path="sample-reference" element={<Navigate to="/" replace />} />
                    <Route path="live-map" element={<LiveMapPage />} />

                    <Route path="rides" element={<RidesPage />} />
                    <Route path="regions" element={<RegionsListPage />} />
                    <Route path="regions/add" element={<RegionFormPage />} />
                    <Route path="regions/edit/:id" element={<RegionFormPage />} />
                    <Route path="vehicles" element={<VehiclesListPage />} />
                    <Route path="vehicles/list" element={<Navigate to="/vehicles" replace />} />
                    <Route path="vehicles/add" element={<VehicleFormPage />} />
                    <Route path="vehicles/edit/:id" element={<VehicleFormPage />} />
                    <Route path="vehicle-requirements" element={<VehicleRequirementsListPage />} />
                    <Route
                      path="vehicle-requirements/list"
                      element={<Navigate to="/vehicle-requirements" replace />}
                    />
                    <Route path="vehicle-requirements/add" element={<VehicleRequirementFormPage />} />
                    <Route
                      path="vehicle-requirements/edit/:id"
                      element={<VehicleRequirementFormPage />}
                    />

                    <Route path="riders" element={<RidersListPage />} />
                    <Route path="riders/list" element={<Navigate to="/riders" replace />} />
                    <Route path="riders/add" element={<RiderFormPage />} />
                    <Route path="riders/edit/:id" element={<RiderFormPage />} />
                    <Route path="drivers" element={<DriversListPage />} />
                    <Route path="drivers/add" element={<DriverFormPage />} />
                    <Route path="drivers/edit/:id" element={<DriverFormPage />} />
                    <Route path="documents" element={<DocumentsListPage />} />
                    <Route path="documents/add" element={<DocumentFormPage />} />
                    <Route path="documents/edit/:id" element={<DocumentFormPage />} />
                    <Route path="compliance" element={<Navigate to="/documents" replace />} />
                    <Route path="reviews" element={<ReviewsPage />} />
                    <Route path="badges" element={<BadgesListPage />} />
                    <Route path="badges/add" element={<BadgeFormPage />} />
                    <Route path="badges/edit/:id" element={<BadgeFormPage />} />
                    <Route path="achievements" element={<Navigate to="/badges" replace />} />
                    <Route path="deletion-requests" element={<Navigate to="/badges" replace />} />
                    <Route path="levels" element={<LevelsListPage />} />
                    <Route path="levels/add" element={<LevelFormPage />} />
                    <Route path="levels/edit/:id" element={<LevelFormPage />} />

                    <Route path="food-orders" element={<FoodOrdersPage />} />
                    <Route path="restaurants" element={<RestaurantsListPage />} />
                    <Route path="restaurants/add" element={<RestaurantFormPage />} />
                    <Route path="restaurants/edit/:id" element={<RestaurantFormPage />} />
                    <Route path="categories" element={<CategoriesListPage />} />
                    <Route path="categories/add" element={<CategoryFormPage />} />
                    <Route path="categories/edit/:id" element={<CategoryFormPage />} />
                    <Route path="food-regions" element={<FoodRegionsListPage />} />
                    <Route path="food-regions/add" element={<FoodRegionFormPage />} />
                    <Route path="food-regions/edit/:id" element={<FoodRegionFormPage />} />
                    <Route path="food-delivery" element={<FoodDeliveryListPage />} />
                    <Route path="food-delivery/add" element={<FoodDeliveryFormPage />} />
                    <Route path="food-delivery/edit/:id" element={<FoodDeliveryFormPage />} />
                    <Route path="city-routes" element={<IntercityRoutesListPage />} />
                    <Route path="city-routes/add" element={<IntercityRouteFormPage />} />
                    <Route path="city-routes/edit/:id" element={<IntercityRouteFormPage />} />
                    <Route path="time-slots" element={<TimeSlotsListPage />} />
                    <Route path="time-slots/add" element={<TimeSlotFormPage />} />
                    <Route path="time-slots/edit/:id" element={<TimeSlotFormPage />} />

                    <Route path="promos" element={<PromosListPage />} />
                    <Route path="promos/add" element={<PromoFormPage />} />
                    <Route path="promos/edit/:id" element={<PromoFormPage />} />
                    <Route path="referrals" element={<ReferralsListPage />} />
                    <Route
                      path="referrals/settings"
                      element={<Navigate to="/settings/referrals" replace />}
                    />
                    <Route path="campaigns" element={<CampaignsListPage />} />
                    <Route path="campaigns/add" element={<CampaignFormPage />} />
                    <Route path="campaigns/edit/:id" element={<CampaignFormPage />} />
                    <Route path="partner-memberships" element={<PartnerMembershipsPage />} />
                    <Route path="subscriptions" element={<SubscriptionsListPage />} />
                    <Route path="subscriptions/add" element={<SubscriptionFormPage />} />
                    <Route path="subscriptions/edit/:id" element={<SubscriptionFormPage />} />

                    <Route path="finance/earnings" element={<EarningsPage />} />
                    <Route path="finance/driver-withdrawals" element={<DriverWithdrawalsPage />} />
                    <Route
                      path="finance/restaurant-withdrawals"
                      element={<RestaurantWithdrawalsPage />}
                    />
                    <Route path="finance/reports" element={<FinanceReportsPage />} />
                    <Route path="finance/wallet-ledger" element={<WalletLedgerPage />} />
                    <Route path="earnings" element={<Navigate to="/finance/earnings" replace />} />
                    <Route
                      path="payouts"
                      element={<Navigate to="/finance/driver-withdrawals" replace />}
                    />
                    <Route
                      path="driver-withdrawals"
                      element={<Navigate to="/finance/driver-withdrawals" replace />}
                    />
                    <Route
                      path="restaurant-withdrawals"
                      element={<Navigate to="/finance/restaurant-withdrawals" replace />}
                    />
                    <Route
                      path="finance-reports"
                      element={<Navigate to="/finance/reports" replace />}
                    />
                    <Route
                      path="wallet-ledger"
                      element={<Navigate to="/finance/wallet-ledger" replace />}
                    />
                    <Route
                      path="withdrawals"
                      element={<Navigate to="/finance/driver-withdrawals" replace />}
                    />

                    <Route path="support" element={<SupportPage />} />
                    <Route path="support/agents/add" element={<SupportAgentFormPage />} />
                    <Route path="support/agents/edit/:id" element={<SupportAgentFormPage />} />
                    <Route path="disputes" element={<DisputesPage />} />
                    <Route path="website" element={<WebsitePage />} />
                    <Route path="website/pages/edit/:id" element={<WebsitePageEditPage />} />
                    <Route path="website/faqs/add" element={<WebsiteFaqFormPage />} />
                    <Route path="website/faqs/edit/:id" element={<WebsiteFaqFormPage />} />
                    <Route path="landing" element={<Navigate to="/website" replace />} />

                    <Route path="settings" element={<SettingsShell />}>
                      <Route index element={<Navigate to="brand" replace />} />
                      <Route path="brand" element={<BrandSettingsPage />} />
                      <Route path="localisation" element={<LocalisationSettingsPage />} />
                      <Route path="modules" element={<ModulesSettingsPage />} />
                      <Route path="rides" element={<RidesSettingsPage />} />
                      <Route path="parcels" element={<ParcelsSettingsPage />} />
                      <Route path="surge" element={<SurgeSettingsPage />} />
                      <Route path="referrals" element={<ReferralSettingsPage />} />
                      <Route path="food-delivery" element={<FoodDeliverySettingsPage />} />
                      <Route path="markets" element={<MarketsSettingsPage />} />
                      <Route path="currencies" element={<CurrenciesSettingsPage />} />
                      <Route path="payments" element={<PaymentsSettingsPage />} />
                      <Route path="notifications" element={<NotificationsSettingsPage />} />
                      <Route path="email" element={<EmailSettingsPage />} />
                      <Route path="sms" element={<SmsSettingsPage />} />
                      <Route path="support" element={<SupportSettingsPage />} />
                      <Route path="integrations" element={<IntegrationsSettingsPage />} />
                      <Route path="realtime" element={<RealtimeSettingsPage />} />
                      <Route path="security" element={<SecuritySettingsPage />} />
                    </Route>
                    <Route path="team" element={<TeamListPage />} />
                    <Route path="team/add" element={<TeamMemberFormPage />} />
                    <Route path="team/edit/:id" element={<TeamMemberFormPage />} />
                    <Route path="team/roles" element={<RolesListPage />} />
                    <Route path="team/roles/add" element={<RoleFormPage />} />
                    <Route path="team/roles/:id/edit" element={<RoleFormPage />} />
                    <Route path="audit-log" element={<AuditLogPage />} />
                    <Route path="auditing" element={<Navigate to="/audit-log" replace />} />
                    <Route path="system-health" element={<SystemHealthPage />} />
                    <Route path="profile" element={<ProfilePage />} />

                    {/* Legacy aliases */}
                    <Route path="food" element={<Navigate to="/food-orders" replace />} />
                    <Route path="users" element={<Navigate to="/drivers" replace />} />
                  </Route>
                </Route>
              </Route>
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </DataSourceProvider>
      </PermissionsProvider>
    </AuthProvider>
  );
}
