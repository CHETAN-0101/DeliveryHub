package eureka

import "encoding/xml"

// Eureka represents metadata as one child element per key.
type Metadata map[string]string

type metadataEntry struct {
	XMLName xml.Name
	Value   string `xml:",chardata"`
}

type metadataFields struct {
	Entries []metadataEntry `xml:",any"`
}

func (m Metadata) MarshalXML(e *xml.Encoder, start xml.StartElement) error {
	var fields metadataFields
	for key, value := range m {
		fields.Entries = append(fields.Entries, metadataEntry{xml.Name{Local: key}, value})
	}
	return e.EncodeElement(fields, start)
}

func (m *Metadata) UnmarshalXML(d *xml.Decoder, start xml.StartElement) error {
	var fields metadataFields
	if err := d.DecodeElement(&fields, &start); err != nil {
		return err
	}
	*m = make(Metadata, len(fields.Entries))
	for _, field := range fields.Entries {
		(*m)[field.XMLName.Local] = field.Value
	}
	return nil
}
