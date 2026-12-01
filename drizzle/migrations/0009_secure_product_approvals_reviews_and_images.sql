CREATE OR REPLACE FUNCTION public.guard_product_approval()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.has_role(auth.uid(), 'admin') THEN
    IF TG_OP = 'INSERT' THEN
      IF NEW.is_branded THEN
        NEW.status := 'pending_admin_review'::public.product_status;
      ELSE
        NEW.status := 'approved'::public.product_status;
      END IF;
    ELSE
      IF NEW.status IS DISTINCT FROM OLD.status THEN
        RAISE EXCEPTION 'Only admins can change product approval status';
      END IF;

      IF (OLD.is_branded OR NEW.is_branded) AND (
        NEW.title IS DISTINCT FROM OLD.title
        OR NEW.description IS DISTINCT FROM OLD.description
        OR NEW.category IS DISTINCT FROM OLD.category
        OR NEW.images IS DISTINCT FROM OLD.images
        OR NEW.eco_attributes IS DISTINCT FROM OLD.eco_attributes
        OR NEW.is_branded IS DISTINCT FROM OLD.is_branded
        OR NEW.brand_name IS DISTINCT FROM OLD.brand_name
      ) THEN
        NEW.status := 'pending_admin_review'::public.product_status;
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS products_guard_approval ON public.products;
CREATE TRIGGER products_guard_approval
BEFORE INSERT OR UPDATE ON public.products
FOR EACH ROW EXECUTE FUNCTION public.guard_product_approval();

DROP POLICY IF EXISTS "Anyone can read reviews" ON public.product_reviews;
CREATE POLICY "Public reads approved product reviews"
ON public.product_reviews
FOR SELECT
TO anon, authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.products p
    JOIN public.sellers s ON s.id = p.seller_id
    WHERE p.id = product_reviews.product_id
      AND p.status = 'approved'::public.product_status
      AND s.approval_status = 'approved'::public.seller_approval_status
  )
);

DROP POLICY IF EXISTS "anyone can view product images" ON storage.objects;
CREATE POLICY "sellers read own product images"
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'product-images'
  AND (storage.foldername(name))[1] = (auth.uid())::text
);