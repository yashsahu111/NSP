-- 1. Create the properties table
CREATE TABLE IF NOT EXISTS public.owner_properties (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    owner_id UUID REFERENCES auth.users(id) NOT NULL,
    property_title TEXT NOT NULL,
    locality TEXT NOT NULL,
    campuses JSONB, -- Array of campus names
    category TEXT NOT NULL,
    occupancy_tiers JSONB, -- Array of selected tiers
    monthly_tariff NUMERIC NOT NULL,
    deposit_terms TEXT,
    amenities JSONB, -- Array of selected amenities
    media_url TEXT, -- Path to virtual media
    kyc_document_path TEXT NOT NULL,
    audit_status TEXT DEFAULT 'Pending Campus Ambassador Inspection' CHECK (audit_status IN ('Pending Campus Ambassador Inspection', 'Verified', 'Rejected')),
    sync_whatsapp BOOLEAN DEFAULT FALSE,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 2. Create RLS policies for security
ALTER TABLE public.owner_properties ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owners can view their own properties" ON public.owner_properties
    FOR SELECT USING (auth.uid() = owner_id);

CREATE POLICY "Owners can update their own properties" ON public.owner_properties
    FOR UPDATE USING (auth.uid() = owner_id);

CREATE POLICY "Owners can insert their own properties" ON public.owner_properties
    FOR INSERT WITH CHECK (auth.uid() = owner_id);
