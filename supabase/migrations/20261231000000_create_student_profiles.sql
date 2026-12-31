-- 1. Create the student_profiles table
CREATE TABLE IF NOT EXISTS public.student_profiles (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    user_id UUID REFERENCES auth.users(id) NOT NULL UNIQUE,
    full_legal_name TEXT NOT NULL,
    dob DATE,
    gender TEXT,
    phone TEXT,
    email TEXT,
    permanent_address TEXT,
    city TEXT,
    state TEXT,
    pincode TEXT,
    nationality TEXT DEFAULT 'Indian',
    photo_url TEXT,
    id_type TEXT,
    id_number_last4 TEXT,
    id_front_path TEXT,
    id_back_path TEXT,
    college_name TEXT,
    course_branch TEXT,
    year_of_study TEXT,
    enrollment_number TEXT,
    college_address TEXT,
    college_id_path TEXT,
    guardian_name TEXT,
    guardian_relation TEXT,
    guardian_phone TEXT,
    emergency_name TEXT,
    emergency_relation TEXT,
    emergency_phone TEXT,
    local_guardian_name TEXT,
    local_guardian_phone TEXT,
    blood_group TEXT,
    vehicle_type TEXT,
    vehicle_number TEXT,
    consent_accepted BOOLEAN DEFAULT FALSE,
    profile_completion INTEGER DEFAULT 0,
    kyc_status TEXT DEFAULT 'incomplete' CHECK (kyc_status IN ('incomplete', 'submitted', 'verified')),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 2. Create RLS policies for security
ALTER TABLE public.student_profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own profile" ON public.student_profiles
    FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can update their own profile" ON public.student_profiles
    FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own profile" ON public.student_profiles
    FOR INSERT WITH CHECK (auth.uid() = user_id);
