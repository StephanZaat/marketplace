import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import toast from "react-hot-toast";
import api, { CategoryTree, ListingDetail, catName } from "../../api";
import { useLang } from "../../contexts/LanguageContext";
import { usePhotoUploads } from "../../hooks/usePhotoUploads";
import { apiErrorMessage } from "../../lib/apiError";
import { findCategoryPath, guessCategory } from "../../lib/guessCategory";
import { CONDITIONS, conditionLabel } from "../../lib/labels";
import Hint from "../Hint";
import PhotoUploader from "../PhotoUploader";
import AttributeFields from "./AttributeFields";
import CategoryPicker from "./CategoryPicker";
import PriceField from "./PriceField";

interface FormData {
  title: string;
  description: string;
  price: number | null;
  is_free: boolean;
  is_negotiable: boolean;
  condition: string;
  category_id: string;
}

const FIELD_ORDER = ["title", "category_id", "price", "description"] as const;
const WITHOUT_PRICE = ["jobs", "services"];
const MAX_TITLE = 200;
const MAX_DESCRIPTION = 1000;

function initialValues(listing: ListingDetail | null): FormData {
  const price = listing ? parseFloat(listing.price) : null;
  return {
    title: listing?.title ?? "",
    description: listing?.description ?? "",
    price,
    is_free: price === 0,
    is_negotiable: listing?.is_negotiable ?? false,
    condition: listing?.condition ?? "good",
    category_id: listing?.category_id ?? "",
  };
}

export default function ListingForm({ tree, listing }: { tree: CategoryTree[]; listing: ListingDetail | null }) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { t, lang } = useLang();
  const uploads = usePhotoUploads(listing?.id);
  const { setSaved } = uploads;
  const [submitting, setSubmitting] = useState(false);
  const [suggestionDismissed, setSuggestionDismissed] = useState(false);
  const [attributes, setAttributes] = useState<Record<string, string>>((listing?.attributes as Record<string, string>) ?? {});
  // Editing: where the ad is now. New: the category page the seller came from (?category=cars).
  const [path, setPath] = useState<CategoryTree[]>(() => {
    const slug = searchParams.get("category");
    if (listing) return findCategoryPath(tree, (c) => c.id === listing.category_id);
    return slug ? findCategoryPath(tree, (c) => c.slug === slug) : [];
  });

  const { register, handleSubmit, setValue, watch, formState: { errors, isSubmitted } } = useForm<FormData>({ defaultValues: initialValues(listing) });
  const [title, description, price, isFree] = watch(["title", "description", "price", "is_free"]);

  useEffect(() => {
    if (listing) setSaved(listing.images);
  }, [listing, setSaved]);

  const noPrice = WITHOUT_PRICE.includes(path[0]?.slug ?? "");
  // The price has its own input (two currencies), so it isn't registered on one. Without
  // a price field, or with "Free" ticked, there is nothing to check.
  useEffect(() => {
    register("price", {
      validate: (v, form) => {
        if (noPrice || form.is_free) return true;
        if (v === null) return t.priceRequired;
        if (v < 0) return t.priceMustBePositive;
        return v <= 9_999_999 || t.priceMax;
      },
    });
  }, [register, t, noPrice]);

  // An ad goes in a category without subcategories
  const chosen = path[path.length - 1];
  const chosenId = chosen && chosen.children.length === 0 ? chosen.id : "";
  const pathTouched = useRef(!!chosenId);
  useEffect(() => {
    if (pathTouched.current) setValue("category_id", chosenId, { shouldValidate: isSubmitted });
  }, [chosenId, setValue, isSubmitted]);

  const pickPath = (next: CategoryTree[]) => {
    pathTouched.current = true;
    setPath(next);
    setAttributes({});
  };

  const suggestion = path.length === 0 && !suggestionDismissed ? guessCategory(title, tree) : null;
  const attributeFields = [...path].reverse().find((c) => c.attributes?.length)?.attributes ?? [];

  const descriptionRef = useRef<HTMLTextAreaElement | null>(null);
  const autoResize = useCallback(() => {
    const el = descriptionRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, []);
  useEffect(autoResize, [autoResize, description]);

  const onSubmit = async ({ is_free, ...data }: FormData) => {
    if (uploads.uploading) return;
    if (uploads.failed) { toast.error(t.photosFailed); return; }
    if (uploads.refs.length === 0) { toast.error(t.addAtLeastOnePhoto); return; }
    const free = is_free || noPrice;
    const body = {
      ...data,
      price: free ? 0 : data.price,
      is_negotiable: !free && data.is_negotiable,
      attributes: Object.fromEntries(Object.entries(attributes).filter(([, v]) => String(v).trim() !== "")),
      images: uploads.refs,
    };
    setSubmitting(true);
    try {
      if (listing) {
        await api.patch(`/listings/${listing.id}`, body);
        toast.success(t.listingUpdated);
        navigate(`/listings/${listing.id}`);
      } else {
        const res = await api.post<{ id: string; status: string }>("/listings", body);
        if (res.data.status === "pending") toast.success(t.listingPendingReview, { duration: 6000 });
        else toast.success(t.listingCreated);
        navigate(`/listings/${res.data.id}`);
      }
    } catch (err) {
      toast.error(apiErrorMessage(err, t.failedToSaveListing));
    } finally {
      setSubmitting(false);
    }
  };

  /** Never fail silently: say that something is missing and go to the first field. */
  const onInvalid = (invalid: typeof errors) => {
    toast.error(t.formIncomplete);
    const first = FIELD_ORDER.find((f) => invalid[f]);
    document.getElementById(`field-${first}`)?.scrollIntoView?.({ block: "center", behavior: "smooth" });
  };

  const descriptionField = register("description", {
    validate: (v) => v.trim() !== "" || t.descriptionRequired,
    maxLength: { value: MAX_DESCRIPTION, message: t.descriptionMaxLength },
  });

  return (
    <form onSubmit={handleSubmit(onSubmit, onInvalid)} noValidate className="space-y-6">
      <div id="field-title">
        <label htmlFor="ad-title" className="block text-sm font-medium text-gray-700 mb-1">{t.fieldTitle} *</label>
        <input
          id="ad-title"
          {...register("title", { validate: (v) => v.trim() !== "" || t.titleRequired })}
          maxLength={MAX_TITLE}
          aria-invalid={!!errors.title}
          className="input"
          placeholder={t.titlePlaceholder}
        />
        <FieldError text={errors.title?.message} />
      </div>

      <div id="field-category_id">
        <div className="relative flex items-center gap-1.5 mb-2">
          <h2 className="text-sm font-medium text-gray-700">{t.fieldCategory} *</h2>
          <Hint about={t.fieldCategory}>{t.categoryHint}</Hint>
        </div>
        <input type="hidden" {...register("category_id", { required: t.categoryRequired })} />
        {suggestion && (
          <div role="status" className="mb-2 flex items-center gap-3 bg-ocean-50 border border-ocean-200 rounded-xl px-3 py-2 text-sm">
            <span className="text-ocean-700 flex-1">{t.suggestedCategory} <strong>{catName(suggestion, lang)}</strong></span>
            <button type="button" className="text-ocean-700 font-medium hover:underline py-1" onClick={() => pickPath([suggestion])}>
              {t.useSuggestion}
            </button>
            <button type="button" className="text-gray-500 hover:text-gray-700 py-1" onClick={() => setSuggestionDismissed(true)}>
              {t.dismiss}
            </button>
          </div>
        )}
        <CategoryPicker tree={tree} path={path} onChange={pickPath} />
        <FieldError text={errors.category_id?.message} />
      </div>

      <AttributeFields fields={attributeFields} values={attributes} onChange={(key, value) => setAttributes((prev) => ({ ...prev, [key]: value }))} />

      {!noPrice && (
        <>
          <div>
            <div className="relative flex items-center gap-1.5 mb-1">
              <label htmlFor="ad-condition" className="text-sm font-medium text-gray-700">{t.fieldCondition} *</label>
              <Hint about={t.fieldCondition}><ConditionGuide /></Hint>
            </div>
            <select id="ad-condition" {...register("condition")} className="input w-auto">
              {CONDITIONS.map((c) => <option key={c} value={c}>{conditionLabel(t, c)}</option>)}
            </select>
          </div>

          <PriceField
            value={price}
            onChange={(v) => setValue("price", v, { shouldValidate: isSubmitted })}
            free={isFree}
            error={isFree ? undefined : errors.price?.message}
          >
            <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
              <input type="checkbox" {...register("is_free")} className="rounded" />
              {t.freeLabel}
            </label>
            {!isFree && (
              <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
                <input type="checkbox" {...register("is_negotiable")} className="rounded" />
                {t.negotiableLabel}
              </label>
            )}
          </PriceField>
        </>
      )}

      <div id="field-description">
        <div className="flex items-center justify-between mb-1">
          <label htmlFor="ad-description" className="text-sm font-medium text-gray-700">{t.fieldDescription} *</label>
          <span className={`text-xs ${description.length > MAX_DESCRIPTION * 0.9 ? "text-red-600" : "text-gray-500"}`}>
            {description.length}/{MAX_DESCRIPTION}
          </span>
        </div>
        <textarea
          id="ad-description"
          {...descriptionField}
          ref={(el) => { descriptionField.ref(el); descriptionRef.current = el; }}
          rows={4}
          aria-invalid={!!errors.description}
          className="input resize-none overflow-hidden"
          placeholder={t.descriptionPlaceholder}
        />
        <FieldError text={errors.description?.message} />
      </div>

      <div>
        <PhotoUploader uploads={uploads} />
        <div className="mt-2 flex items-start gap-2 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 text-xs text-amber-800">
          <span className="shrink-0 mt-0.5" aria-hidden>⏳</span>
          <span><span className="font-semibold">{t.listingExpiry}</span> {t.listingExpiryHint}</span>
        </div>
      </div>

      <div className="flex gap-3 pt-2">
        <button type="submit" disabled={submitting || uploads.uploading} className="btn-primary flex-1">
          {uploads.uploading ? t.uploading : submitting ? t.saving : listing ? t.saveChanges : t.createListing}
        </button>
        <button type="button" onClick={() => navigate(-1)} className="btn-secondary px-6">{t.cancel}</button>
      </div>
    </form>
  );
}

function FieldError({ text }: { text?: string }) {
  return text ? <p className="text-red-600 text-xs mt-1">{text}</p> : null;
}

function ConditionGuide() {
  const { t } = useLang();
  const meanings = { new: t.condNew2, like_new: t.condLikeNew2, good: t.condGood2, fair: t.condFair2, poor: t.condPoor2 };
  return (
    <>
      <p className="font-semibold mb-1.5">{t.conditionGuide}</p>
      <ul className="space-y-1">
        {CONDITIONS.map((c) => <li key={c}><span className="font-medium text-sand-300">{conditionLabel(t, c)}</span>: {meanings[c]}</li>)}
      </ul>
    </>
  );
}
