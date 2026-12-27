import { Link } from "react-router-dom";

import { ListingCard } from "../../ListingCard";
import { useLocale } from "../../api";
import EmptyState from "../../components/common/EmptyState";
import Loading from "../../components/common/Loading";
import DashboardLayout, { Notice } from "../../components/layout/DashboardLayout";
import { useMember } from "../../context/member-context";
import { useRequest } from "../../hooks/useRequest";
import { getFavorites } from "../../services/community-service";

export default function SavedProperties() {
    const { t } = useLocale();
    const { favorites } = useMember();
    const { data, error } = useRequest(getFavorites, "favorites");
    // A card disappears as soon as its heart is switched off
    const shown = data?.filter((item) => favorites.has(item.id));

    return (
        <DashboardLayout role="customer" title={t("Saved Properties", "العقارات المحفوظة")}
            subtitle={t("We notify you when the price of a saved property changes.", "نخبرك عند تغيّر سعر عقار محفوظ.")}>
            {error && <Notice tone="error">{error}</Notice>}
            {!data && !error && <Loading />}
            {shown?.length === 0 && (
                <EmptyState title={t("No saved properties yet", "لا توجد عقارات محفوظة بعد")}>
                    <Link to="/properties" className="underline">{t("Explore Properties", "استكشف العقارات")}</Link>
                </EmptyState>
            )}
            {!!shown?.length && (
                <div className="market embedded">
                    <div className="cards">{shown.map((item) => <ListingCard key={item.id} item={item} />)}</div>
                </div>
            )}
        </DashboardLayout>
    );
}
