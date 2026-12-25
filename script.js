  const consentChecked = Boolean(formData.get("consent"));

  if (!consentChecked) {
    message(
      $("#customerAuthMessage"),
      "Please agree to the Privacy Policy and consent to the processing of your details before creating an account.",
      true
    );
    return;
  }
